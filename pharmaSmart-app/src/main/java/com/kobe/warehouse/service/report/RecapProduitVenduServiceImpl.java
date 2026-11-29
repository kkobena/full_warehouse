package com.kobe.warehouse.service.report;

import static com.kobe.warehouse.service.stock.dto.SeuilFilterType.SEUIL_MINI_ATTEINT;

import com.kobe.warehouse.domain.enumeration.InventoryCategory;
import com.kobe.warehouse.service.dto.CreateInventoryFromProduitIds;
import com.kobe.warehouse.service.dto.records.StoreInventoryRecord;
import com.kobe.warehouse.service.inventaire.InventaireService;
import com.kobe.warehouse.service.report.excel.CsvExportService;
import com.kobe.warehouse.service.report.excel.ReportExcelExportService;
import com.kobe.warehouse.service.report.pdf.RecapProduitInvenduPdfService;
import com.kobe.warehouse.service.report.pdf.RecapProduitVenduPdfService;
import com.kobe.warehouse.service.stock.SuggestionProduitService;
import com.kobe.warehouse.service.stock.dto.QauntiteProduitVendus;
import com.kobe.warehouse.service.stock.dto.RecapProduitVendu;
import com.kobe.warehouse.service.stock.dto.RecapProduitVenduRequestParam;
import com.kobe.warehouse.service.stock.dto.RecapProduitVenduSummary;
import com.kobe.warehouse.service.stock.dto.StockFilterType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@Transactional
public class RecapProduitVenduServiceImpl implements RecapProduitVenduService {
    private static final String[] headers = {
        "ID Produit",
        "Libellé Produit",
        "Code CIP",
        "Code EAN Laboratoire",
        "Rayon",
        "Quantité Vendue",
        "Total ca",
        "Total Achat",
        "Stock actuel",
        "Quantité Avoir"
    };

    /**
     * Sous-requête corrélée pour agréger le stock d'un produit (p.id)
     * en se limitant au magasin principal (magasin_id = 1).
     * Évite le produit cartésien issu du JOIN direct sur stock_produit
     * quand plusieurs entrepôts (storage) existent pour le même produit.
     */
    private static final String STOCK_SUBQUERY =
            "(SELECT COALESCE(SUM(st2.qty_stock + st2.qty_ug), 0)" + " FROM stock_produit st2"
                    + " JOIN storage stg2 ON stg2.id = st2.storage_id"
                    + " WHERE st2.produit_id = p.id AND stg2.magasin_id = 1)";

    private final EntityManager entityManager;
    private final ReportExcelExportService excelExportService;
    private final CsvExportService csvExportService;
    private final InventaireService inventaireService;
    private final RecapProduitVenduPdfService recapProduitVenduPdfService;
    private final RecapProduitInvenduPdfService recapProduitInvenduPdfService;
    private final SuggestionProduitService suggestionProduitService;

    public RecapProduitVenduServiceImpl(
            EntityManager entityManager,
            ReportExcelExportService excelExportService,
            CsvExportService csvExportService,
            InventaireService inventaireService,
            RecapProduitVenduPdfService recapProduitVenduPdfService,
            RecapProduitInvenduPdfService recapProduitInvenduPdfService,
            SuggestionProduitService suggestionProduitService) {
        this.entityManager = entityManager;
        this.excelExportService = excelExportService;
        this.csvExportService = csvExportService;
        this.inventaireService = inventaireService;
        this.recapProduitVenduPdfService = recapProduitVenduPdfService;
        this.recapProduitInvenduPdfService = recapProduitInvenduPdfService;
        this.suggestionProduitService = suggestionProduitService;
    }

    /**
     * Ventes agrégées par produit, avant toute jointure de référencement.
     *
     * <p>C'est ce qui empêche le produit cartésien : un produit référencé chez trois fournisseurs et
     * rangé dans deux rayons apparaît six fois dans les jointures, et sommer ses lignes de vente à ce
     * niveau multiplierait ses quantités et son chiffre d'affaires par six. On somme donc d'abord,
     * on joint ensuite — les jointures ne servent plus qu'à afficher et à filtrer.
     *
     * <p>Le {@code %s} reçoit les filtres qui portent sur la vente elle-même ; ceux qui portent sur
     * le produit s'appliquent en dehors, après l'agrégation.
     */
    private static final String VENTES_AGREGEES_PAR_PRODUIT =
            " (SELECT sl.produit_id," + "         SUM(sl.quantity_requested) AS quantity_sold,"
                    + "         SUM(sl.quantity_avoir) AS quantity_avoir,"
                    + "         SUM(sl.sales_amount) AS total_sales_amount,"
                    + "         SUM(cout_achat_ligne(sl.quantity_requested, sl.quantity_ug, sl.cost_amount)) AS total_purchase_amount"
                    + "  FROM sales_line sl"
                    + "  JOIN sales s ON s.id = sl.sales_id AND s.sale_date = sl.sales_sale_date"
                    + "  %s"
                    + "  GROUP BY sl.produit_id) v";

    /** Le socle commun : les ventes déjà agrégées, puis le produit et ses référencements. */
    private String buildBaseFrom(String salesWhere) {
        return (" FROM " + VENTES_AGREGEES_PAR_PRODUIT.formatted(salesWhere)
                + " JOIN produit p ON p.id = v.produit_id "
                + " LEFT JOIN fournisseur_produit fp ON fp.produit_id = p.id "
                + " LEFT JOIN rayon_produit rp ON rp.produit_id = p.id "
                + " LEFT JOIN rayon r ON r.id = rp.rayon_id ");
    }

    /**
     * Filtres portant sur la vente : période, caissier, quantité de la ligne, prix pratiqué. Ils
     * s'appliquent <b>avant</b> l'agrégation, sur {@code sales_line} et {@code sales}.
     */
    private QuerySpec buildSalesWhereClause(RecapProduitVenduRequestParam requestParam) {
        StringBuilder where = new StringBuilder(" WHERE COALESCE(s.canceled, false) = false AND s.statut = 'CLOSED' ");
        Map<String, Object> params = new HashMap<>();

        LocalDate startDate = requestParam.startDate();
        LocalDate endDate = requestParam.endDate();
        LocalTime startTime = requestParam.startTime();
        LocalTime endTime = requestParam.endTime();
        if (startDate != null && endDate != null && startTime != null && endTime != null) {
            where.append(" AND sl.created_at BETWEEN :fromDateTime AND :toDateTime");
            params.put("fromDateTime", LocalDateTime.of(startDate, startTime));
            params.put("toDateTime", LocalDateTime.of(endDate, endTime));
            where.append(" AND s.sale_date >= :startDate ");
            params.put("startDate", startDate); // à cause la partition postgresql sur sale_date
        } else if (startDate != null && endDate != null) {
            where.append(" AND s.sale_date BETWEEN :startDate AND :endDate");
            params.put("startDate", startDate);
            params.put("endDate", endDate);
        }

        if (requestParam.userId() != null) {
            where.append(" AND s.caissier_id = :userId");
            params.put("userId", requestParam.userId());
        }
        if (requestParam.quantitySold() != null) {
            if (requestParam.quantitySold() == 0) {
                // Pour les produits invendus, on cherche les produits sans ventes
                // Cette condition sera gérée dans la requête HAVING
            } else {
                where.append(" AND sl.quantity_requested = :quantitySold");
                params.put("quantitySold", requestParam.quantitySold());
            }
        }
        if (Boolean.TRUE.equals(requestParam.unitPriceLessThanPurchasePrice())) {
            where.append(" AND  sl.net_unit_price < sl.cost_amount");
        }

        return new QuerySpec(where.toString(), params);
    }

    /**
     * Filtres portant sur le produit : recherche, rayon, fournisseur, seuil mini, stock. Ils
     * s'appliquent <b>après</b> l'agrégation, sur le produit et ses référencements — donc sans
     * pouvoir démultiplier quoi que ce soit.
     */
    private QuerySpec buildProduitWhereClause(RecapProduitVenduRequestParam requestParam) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        Map<String, Object> params = new HashMap<>();

        if (StringUtils.hasText(requestParam.searchTerm())) {
            where.append(
                    " AND (UPPER(p.libelle) LIKE :q OR UPPER(p.code_ean_labo) LIKE :q OR UPPER(fp.code_cip) LIKE :q OR UPPER(fp.code_ean) LIKE :q)");
            params.put("q", requestParam.searchTerm().toUpperCase() + "%");
        }
        if (requestParam.rayonId() != null) {
            where.append(" AND r.id = :rayonId");
            params.put("rayonId", requestParam.rayonId());
        }
        if (requestParam.fournisseurId() != null) {
            where.append(" AND fp.fournisseur_id = :fournisseurId");
            params.put("fournisseurId", requestParam.fournisseurId());
        }
        if ((requestParam.seuilFilterType() != null && requestParam.seuilFilterType() != SEUIL_MINI_ATTEINT)
                && requestParam.seuilValue() != null) {
            switch (requestParam.seuilFilterType()) {
                case EQUAL_TO -> where.append(" AND p.qty_seuil_mini=:seuilValue");
                case GREATER_THAN -> where.append(" AND p.qty_seuil_mini>:seuilValue");
                case LESS_THAN -> where.append(" AND p.qty_seuil_mini<:seuilValue");
                case GREATER_THAN_OR_EQUAL_TO -> where.append(" AND p.qty_seuil_mini>=:seuilValue");
                case LESS_THAN_OR_EQUAL_TO -> where.append(" AND p.qty_seuil_mini<=:seuilValue");
                default -> where.append(" AND p.qty_seuil_mini<>:seuilValue"); // on ne devrait jamais passer ici
            }
            params.put("seuilValue", requestParam.seuilValue());
        }
        // « Rupture de stock » ne compare à rien : l'écran ne propose pas de valeur pour ce choix,
        // et le filtre doit donc s'appliquer sur son seul intitulé. Le traiter dans le switch
        // ci-dessous le rendrait inopérant, la condition portant sur une valeur absente.
        if (requestParam.stockFilterType() == StockFilterType.OUT_OF_STOCK) {
            where.append(" AND ").append(STOCK_SUBQUERY).append(" <= 0");
        } else if (requestParam.stockFilterType() != null && requestParam.stockValue() != null) {
            switch (requestParam.stockFilterType()) {
                case EQUAL_TO -> where.append(" AND ").append(STOCK_SUBQUERY).append(" = :stockValue");
                case GREATER_THAN ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" > :stockValue");
                case LESS_THAN -> where.append(" AND ").append(STOCK_SUBQUERY).append(" < :stockValue");
                case GREATER_THAN_OR_EQUAL_TO ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" >= :stockValue");
                case LESS_THAN_OR_EQUAL_TO ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" <= :stockValue");
                case NOT_EQUAL_TO ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" <> :stockValue");
                case OUT_OF_STOCK -> {
                    /* traité au-dessus */
                }
            }
            params.put("stockValue", requestParam.stockValue());
        }

        return new QuerySpec(where.toString(), params);
    }

    private String buildCountSql(
            QuerySpec salesSpec, QuerySpec produitSpec, RecapProduitVenduRequestParam requestParam) {
        String having = buildHavingClause(requestParam);
        String baseFrom = buildBaseFrom(salesSpec.where);

        if (!having.isEmpty()) {
            // Lorsqu'un HAVING avec une sous-requête corrélée (STOCK_SUBQUERY sur p.id) est présent,
            // PostgreSQL exige que p.id soit groupé. On encapsule dans une sous-requête avec GROUP BY.
            return "SELECT COUNT(*) FROM (" + "SELECT p.id"
                    + baseFrom + produitSpec.where + " GROUP BY p.id, p.qty_seuil_mini"
                    + having
                    + ") sub";
        }
        return "SELECT COUNT(DISTINCT p.id)" + baseFrom + produitSpec.where;
    }

    private long getCountTotalPages(
            QuerySpec salesSpec, QuerySpec produitSpec, RecapProduitVenduRequestParam requestParam) {
        // Count query
        String countSql = buildCountSql(salesSpec, produitSpec, requestParam);

        Query countQuery = entityManager.createNativeQuery(countSql);
        salesSpec.params.forEach(countQuery::setParameter);
        produitSpec.params.forEach(countQuery::setParameter);
        return ((Number) countQuery.getSingleResult()).longValue();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<RecapProduitVendu> getRecapProduitVenduReport(
            RecapProduitVenduRequestParam requestParam, Pageable pageable) {
        // Build dynamic native SQL
        StringBuilder sb = new StringBuilder();
        QuerySpec salesSpec = buildSalesWhereClause(requestParam);
        QuerySpec produitSpec = buildProduitWhereClause(requestParam);

        // Les agrégats viennent de `v`, déjà groupé par produit : MIN() ne fait que les reconduire
        // ligne à ligne, puisqu'ils sont constants pour un produit donné. C'est ce qui évite que les
        // référencements fournisseurs et les rayons ne les démultiplient.
        sb.append("SELECT p.id, p.libelle, p.code_ean_labo, ")
                .append(" COALESCE(MIN(fp.code_cip), '') AS code_cip, ")
                .append(" COALESCE(MIN(r.libelle), '') AS rayon_name, ")
                .append(" MIN(v.quantity_sold) AS quantity_sold, ")
                .append(" MIN(v.quantity_avoir) AS quantity_avoir, ")
                .append(" MIN(v.total_sales_amount) AS total_sales_amount, ")
                .append(" MIN(v.total_purchase_amount) AS total_purchase_amount, ")
                .append(STOCK_SUBQUERY)
                .append(" AS total_total_stock ")
                .append(buildBaseFrom(salesSpec.where));

        String groupBy = " GROUP BY p.id, p.libelle, p.code_ean_labo";

        String baseFromWhere = sb + produitSpec.where;

        // Data query with pagination and ordering by total sales desc
        String dataSql =
                baseFromWhere + groupBy + buildHavingClause(requestParam) + " ORDER BY total_sales_amount DESC";
        Query dataQuery = entityManager.createNativeQuery(dataSql);
        salesSpec.params.forEach(dataQuery::setParameter);
        produitSpec.params.forEach(dataQuery::setParameter);
        long totalElements = 0;
        if (pageable.isPaged()) {
            dataQuery.setFirstResult((int) pageable.getOffset());
            dataQuery.setMaxResults(pageable.getPageSize());
            totalElements = getCountTotalPages(salesSpec, produitSpec, requestParam);
        }

        @SuppressWarnings("unchecked")
        List<Object[]> rows = dataQuery.getResultList();
        List<RecapProduitVendu> content = new ArrayList<>();
        for (Object[] r : rows) {
            Integer id = r[0] != null ? ((Number) r[0]).intValue() : null;
            String libelle = (String) r[1];
            String codeEanLaboratoire = (String) r[2];
            String codeCip = (String) r[3];
            String rayonName = (String) r[4];
            Integer qtySold = r[5] != null ? ((Number) r[5]).intValue() : 0;
            Integer qtyAvoir = r[6] != null ? ((Number) r[6]).intValue() : 0;
            Integer totalSales = r[7] != null ? ((Number) r[7]).intValue() : 0;
            Integer totalPurchase = r[8] != null ? ((Number) r[8]).intValue() : 0;
            Integer totalTotalStock = r[9] != null ? ((Number) r[9]).intValue() : 0;
            content.add(new RecapProduitVendu(
                    id,
                    libelle,
                    codeCip,
                    codeEanLaboratoire,
                    rayonName,
                    qtySold,
                    qtyAvoir,
                    totalSales,
                    totalPurchase,
                    totalTotalStock));
        }

        return new PageImpl<>(content, pageable, totalElements);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<RecapProduitVendu> getRecapProduitInvenduReport(
            RecapProduitVenduRequestParam requestParam, Pageable pageable) {
        // Build query for products with no sales in the period
        StringBuilder sb = new StringBuilder();
        QuerySpec spec = buildWhereClauseForUnsold(requestParam);

        sb.append("SELECT p.id, p.libelle, p.code_ean_labo, ")
                .append(" COALESCE(MIN(fp.code_cip), '') AS code_cip, ")
                .append(" COALESCE(MIN(r.libelle), '') AS rayon_name, ")
                .append(" 0 AS quantity_sold, ")
                .append(" 0 AS quantity_avoir, ")
                .append(" COALESCE(")
                .append(STOCK_SUBQUERY)
                .append(" * p.regular_unit_price, 0) AS total_sales_amount, ")
                .append(" COALESCE(")
                .append(STOCK_SUBQUERY)
                .append(" * p.cost_amount, 0) AS total_purchase_amount, ")
                .append(" COALESCE(")
                .append(STOCK_SUBQUERY)
                .append(", 0) AS total_stock ")
                .append(" FROM produit p ")
                .append(" LEFT JOIN fournisseur_produit fp ON fp.produit_id = p.id ")
                .append(" LEFT JOIN rayon_produit rp ON rp.produit_id = p.id ")
                .append(" LEFT JOIN rayon r ON r.id = rp.rayon_id ")
                .append(" WHERE p.id NOT IN (")
                .append("   SELECT DISTINCT sl.produit_id FROM sales_line sl ")
                .append("   JOIN sales s ON s.id = sl.sales_id AND s.sale_date = sl.sales_sale_date ")
                .append("   WHERE COALESCE(s.canceled, false) = false AND s.statut = 'CLOSED' ");

        // Add date filtering for the subquery
        LocalDate startDate = requestParam.startDate();
        LocalDate endDate = requestParam.endDate();
        if (startDate != null && endDate != null) {
            sb.append(" AND s.sale_date BETWEEN :startDate AND :endDate ");
        }
        sb.append(" ) ");

        // Add additional filters
        sb.append(spec.where);
        sb.append(" GROUP BY p.id, p.libelle, p.code_ean_labo");
        sb.append(" ORDER BY p.libelle");

        String dataSql = sb.toString();
        Query dataQuery = entityManager.createNativeQuery(dataSql);
        spec.params.forEach(dataQuery::setParameter);
        if (startDate != null && endDate != null) {
            dataQuery.setParameter("startDate", startDate);
            dataQuery.setParameter("endDate", endDate);
        }

        long totalElements = 0;
        if (pageable.isPaged()) {
            dataQuery.setFirstResult((int) pageable.getOffset());
            dataQuery.setMaxResults(pageable.getPageSize());
            // Count query
            totalElements = getCountUnsoldProducts(requestParam);
        }

        @SuppressWarnings("unchecked")
        List<Object[]> rows = dataQuery.getResultList();
        List<RecapProduitVendu> content = new ArrayList<>();
        for (Object[] r : rows) {
            Integer id = r[0] != null ? ((Number) r[0]).intValue() : null;
            String libelle = (String) r[1];
            String codeEanLaboratoire = (String) r[2];
            String codeCip = (String) r[3];
            String rayonName = (String) r[4];
            Integer totalSales = r[7] != null ? ((Number) r[7]).intValue() : 0;
            Integer totalPurchase = r[8] != null ? ((Number) r[8]).intValue() : 0;
            Integer totalStock = r[9] != null ? ((Number) r[9]).intValue() : 0;
            content.add(new RecapProduitVendu(
                    id, libelle, codeCip, codeEanLaboratoire, rayonName, 0, 0, totalSales, totalPurchase, totalStock));
        }

        return new PageImpl<>(content, pageable, totalElements);
    }

    @Override
    public RecapProduitVenduSummary getRecapProduitVenduSummary(RecapProduitVenduRequestParam requestParam) {
        QuerySpec salesSpec = buildSalesWhereClause(requestParam);
        QuerySpec produitSpec = buildProduitWhereClause(requestParam);

        // Même montage que la liste : les ventes sont agrégées avant les jointures de
        // référencement, sans quoi un produit multi-fournisseurs verrait ses totaux démultipliés —
        // et le résumé afficherait un chiffre d'affaires supérieur à la somme de ses lignes.
        String innerSql = "SELECT p.id," + " MIN(v.quantity_sold) AS qty_sold,"
                + " MIN(v.quantity_avoir) AS qty_avoir,"
                + " MIN(v.total_sales_amount) AS sales_amount,"
                + " MIN(v.total_purchase_amount) AS purchase_amount,"
                + " "
                + STOCK_SUBQUERY + " AS stock" + buildBaseFrom(salesSpec.where)
                + " "
                + produitSpec.where + " GROUP BY p.id";

        String sql = "SELECT COUNT(*) AS total_products," + " COALESCE(SUM(inner_q.qty_sold), 0) AS quantity_sold,"
                + " COALESCE(SUM(inner_q.qty_avoir), 0) AS quantity_avoir,"
                + " COALESCE(SUM(inner_q.sales_amount), 0) AS total_sales_amount,"
                + " COALESCE(SUM(inner_q.purchase_amount), 0) AS total_purchase_amount,"
                + " COALESCE(SUM(inner_q.stock), 0) AS total_stock"
                + " FROM ("
                + innerSql + ") inner_q";

        Query q = entityManager.createNativeQuery(sql);
        salesSpec.params.forEach(q::setParameter);
        produitSpec.params.forEach(q::setParameter);
        Object[] row = (Object[]) q.getSingleResult();
        Long totalProducts = row[0] != null ? ((Number) row[0]).longValue() : 0L;
        Integer qtySold = row[1] != null ? ((Number) row[1]).intValue() : 0;
        Integer qtyAvoir = row[2] != null ? ((Number) row[2]).intValue() : 0;
        Long totalSales = row[3] != null ? ((Number) row[3]).longValue() : 0L;
        Long totalPurchase = row[4] != null ? ((Number) row[4]).longValue() : 0L;
        Long totalStock = row[5] != null ? ((Number) row[5]).longValue() : 0L;
        return new RecapProduitVenduSummary(totalProducts, qtySold, qtyAvoir, totalSales, totalPurchase, totalStock);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportToPdf(RecapProduitVenduRequestParam requestParam) {
        Page<RecapProduitVendu> data = getRecapProduitVenduReport(requestParam, Pageable.unpaged());
        RecapProduitVenduSummary summary = getRecapProduitVenduSummary(requestParam);
        return recapProduitVenduPdfService.export(data, summary, requestParam);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportToExcel(RecapProduitVenduRequestParam requestParam) throws IOException {
        List<RecapProduitVendu> data =
                getRecapProduitVenduReport(requestParam, Pageable.unpaged()).getContent();

        return excelExportService.createExcelReport(
                buildReportTitle(requestParam.startDate(), requestParam.endDate()), headers, data, (row, dto) -> {
                    row.createCell(0).setCellValue(dto.id().toString());
                    row.createCell(1).setCellValue(dto.libelle());
                    row.createCell(2).setCellValue(dto.codeCip());
                    row.createCell(3)
                            .setCellValue(
                                    StringUtils.hasText(dto.codeEanLaboratoire()) ? dto.codeEanLaboratoire() : "");
                    row.createCell(4).setCellValue(dto.rayonName());
                    row.createCell(5).setCellValue(dto.quantitySold());
                    row.createCell(6).setCellValue(dto.totalSalesAmount());
                    row.createCell(7).setCellValue(dto.totalPurchaseAmount());
                    row.createCell(8).setCellValue(dto.stock());
                    row.createCell(9).setCellValue(dto.quantityAvoir());
                });
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportToCsv(RecapProduitVenduRequestParam requestParam) throws IOException {
        List<RecapProduitVendu> data =
                getRecapProduitVenduReport(requestParam, Pageable.unpaged()).getContent();
        byte[] csvData = csvExportService.createCsvReport(
                buildReportTitle(requestParam.startDate(), requestParam.endDate()), headers, data, dto -> new String[] {
                    dto.id().toString(),
                    dto.libelle(),
                    dto.codeCip(),
                    StringUtils.hasText(dto.codeEanLaboratoire()) ? dto.codeEanLaboratoire() : "",
                    dto.rayonName(),
                    String.valueOf(dto.quantitySold()),
                    String.valueOf(dto.totalSalesAmount()),
                    String.valueOf(dto.totalPurchaseAmount()),
                    String.valueOf(dto.stock()),
                    String.valueOf(dto.quantityAvoir())
                });

        return csvExportService.addUtf8Bom(csvData);
    }

    @Override
    public int createSuggestionFromRecapProduitVendu(RecapProduitVenduRequestParam requestParam) {
        return suggestionProduitService.suggestionQuantiteProduitVendus(
                getProduitIdQuantities(requestParam), requestParam.suggerQuantitySold());
    }

    @Override
    public int createInventoryFromRecapProduitVendu(RecapProduitVenduRequestParam requestParam) {
        Set<Integer> ids = requestParam.isInvendu() ? getProduitInvenduIds(requestParam) : getProduitIds(requestParam);
        return inventaireService.createInventoryFromFrom(
                new CreateInventoryFromProduitIds(ids, buildStoreInventoryRecord(requestParam)));
    }

    private StoreInventoryRecord buildStoreInventoryRecord(RecapProduitVenduRequestParam requestParam) {
        DateTimeFormatter formatter = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        String title = "Inventaire des produits invendus du "
                + requestParam.startDate().format(formatter) + " au "
                + requestParam.endDate().format(formatter);
        return new StoreInventoryRecord(null, null, null, InventoryCategory.MAGASIN.name(), null, title);
    }

    private String buildHavingClause(RecapProduitVenduRequestParam requestParam) {
        // Having clause for seuil mini atteint
        if (requestParam.seuilFilterType() != null && requestParam.seuilFilterType() == SEUIL_MINI_ATTEINT) {
            return " HAVING " + STOCK_SUBQUERY + " >= p.qty_seuil_mini ";
        }
        return "";
    }

    private QuerySpec buildWhereClauseForUnsold(RecapProduitVenduRequestParam requestParam) {
        StringBuilder where = new StringBuilder("");
        Map<String, Object> params = new HashMap<>();

        if (StringUtils.hasText(requestParam.searchTerm())) {
            where.append(
                    " AND (UPPER(p.libelle) LIKE :q OR UPPER(p.code_ean_labo) LIKE :q OR UPPER(fp.code_cip) LIKE :q OR UPPER(fp.code_ean) LIKE :q)");
            params.put("q", requestParam.searchTerm().toUpperCase() + "%");
        }
        if (requestParam.rayonId() != null) {
            where.append(" AND r.id = :rayonId");
            params.put("rayonId", requestParam.rayonId());
        }
        if (requestParam.fournisseurId() != null) {
            where.append(" AND fp.fournisseur_id = :fournisseurId");
            params.put("fournisseurId", requestParam.fournisseurId());
        }
        if ((requestParam.seuilFilterType() != null && requestParam.seuilFilterType() != SEUIL_MINI_ATTEINT)
                && requestParam.seuilValue() != null) {
            switch (requestParam.seuilFilterType()) {
                case EQUAL_TO -> where.append(" AND p.qty_seuil_mini=:seuilValue");
                case GREATER_THAN -> where.append(" AND p.qty_seuil_mini>:seuilValue");
                case LESS_THAN -> where.append(" AND p.qty_seuil_mini<:seuilValue");
                case GREATER_THAN_OR_EQUAL_TO -> where.append(" AND p.qty_seuil_mini>=:seuilValue");
                case LESS_THAN_OR_EQUAL_TO -> where.append(" AND p.qty_seuil_mini<=:seuilValue");
                default -> where.append(" AND p.qty_seuil_mini<>:seuilValue");
            }
            params.put("seuilValue", requestParam.seuilValue());
        }
        // Même traitement que pour les produits vendus : « rupture de stock » n'a pas de valeur à
        // comparer.
        if (requestParam.stockFilterType() == StockFilterType.OUT_OF_STOCK) {
            where.append(" AND ").append(STOCK_SUBQUERY).append(" <= 0");
        } else if (requestParam.stockFilterType() != null && requestParam.stockValue() != null) {
            switch (requestParam.stockFilterType()) {
                case EQUAL_TO -> where.append(" AND ").append(STOCK_SUBQUERY).append(" = :stockValue");
                case GREATER_THAN ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" > :stockValue");
                case LESS_THAN -> where.append(" AND ").append(STOCK_SUBQUERY).append(" < :stockValue");
                case GREATER_THAN_OR_EQUAL_TO ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" >= :stockValue");
                case LESS_THAN_OR_EQUAL_TO ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" <= :stockValue");
                case NOT_EQUAL_TO ->
                    where.append(" AND ").append(STOCK_SUBQUERY).append(" <> :stockValue");
                case OUT_OF_STOCK -> {
                    /* traité au-dessus */
                }
            }
            params.put("stockValue", requestParam.stockValue());
        }

        return new QuerySpec(where.toString(), params);
    }

    private long getCountUnsoldProducts(RecapProduitVenduRequestParam requestParam) {
        StringBuilder sb = new StringBuilder();
        QuerySpec spec = buildWhereClauseForUnsold(requestParam);

        sb.append("SELECT COUNT(DISTINCT p.id) FROM produit p ")
                .append(" LEFT JOIN fournisseur_produit fp ON fp.produit_id = p.id ")
                .append(" LEFT JOIN rayon_produit rp ON rp.produit_id = p.id ")
                .append(" LEFT JOIN rayon r ON r.id = rp.rayon_id ")
                .append(" WHERE p.id NOT IN (")
                .append("   SELECT DISTINCT sl.produit_id FROM sales_line sl ")
                .append("   JOIN sales s ON s.id = sl.sales_id AND s.sale_date = sl.sales_sale_date ")
                .append("   WHERE COALESCE(s.canceled, false) = false ");

        LocalDate startDate = requestParam.startDate();
        LocalDate endDate = requestParam.endDate();
        if (startDate != null && endDate != null) {
            sb.append(" AND s.sale_date BETWEEN :startDate AND :endDate ");
        }
        sb.append(" ) ");
        sb.append(spec.where);

        String countSql = sb.toString();
        Query countQuery = entityManager.createNativeQuery(countSql);
        spec.params.forEach(countQuery::setParameter);
        if (startDate != null && endDate != null) {
            countQuery.setParameter("startDate", startDate);
            countQuery.setParameter("endDate", endDate);
        }

        return ((Number) countQuery.getSingleResult()).longValue();
    }

    private String buildReportTitle(LocalDate startDate, LocalDate endDate) {
        DateTimeFormatter formatter = DateTimeFormatter.ofPattern("dd-MM-yyyy");
        return "Recapitulatif des Produits Vendus du " + startDate.format(formatter) + " au "
                + endDate.format(formatter);
    }

    private List<QauntiteProduitVendus> getProduitIdQuantities(RecapProduitVenduRequestParam requestParam) {
        StringBuilder sb = new StringBuilder();
        QuerySpec salesSpec = buildSalesWhereClause(requestParam);
        QuerySpec produitSpec = buildProduitWhereClause(requestParam);

        // La quantité servait à proposer un réassort : démultipliée, elle faisait commander
        // plusieurs fois ce qu'il fallait. Elle vient donc des ventes déjà agrégées.
        sb.append("SELECT p.id, MIN(v.quantity_sold) AS quantity_sold, p.qty_appro, p.qty_seuil_mini ")
                .append(buildBaseFrom(salesSpec.where));

        String groupBy = " GROUP BY p.id,p.qty_appro, p.qty_seuil_mini";

        String sql = sb + produitSpec.where + groupBy + buildHavingClause(requestParam);
        Query q = entityManager.createNativeQuery(sql);
        salesSpec.params.forEach(q::setParameter);
        produitSpec.params.forEach(q::setParameter);
        @SuppressWarnings("unchecked")
        List<Object[]> rows = q.getResultList();
        List<QauntiteProduitVendus> produitIdQuantities = new ArrayList<>();
        for (Object[] r : rows) {
            Integer produitId = r[0] != null ? ((Number) r[0]).intValue() : null;
            Integer quantitySold = r[1] != null ? ((Number) r[1]).intValue() : 0;
            produitIdQuantities.add(new QauntiteProduitVendus(
                    produitId, quantitySold, ((Number) r[2]).intValue(), ((Number) r[3]).intValue()));
        }
        return produitIdQuantities;
    }

    private Set<Integer> getProduitIds(RecapProduitVenduRequestParam requestParam) {
        StringBuilder sb = new StringBuilder();
        QuerySpec salesSpec = buildSalesWhereClause(requestParam);
        QuerySpec produitSpec = buildProduitWhereClause(requestParam);

        sb.append("SELECT DISTINCT p.id ").append(buildBaseFrom(salesSpec.where));

        String sql = sb + produitSpec.where + buildHavingClause(requestParam);
        Query q = entityManager.createNativeQuery(sql);
        salesSpec.params.forEach(q::setParameter);
        produitSpec.params.forEach(q::setParameter);
        @SuppressWarnings("unchecked")
        List<Number> rows = q.getResultList();
        Set<Integer> produitIds = new HashSet<>();
        for (Number r : rows) {
            produitIds.add(r.intValue());
        }
        return produitIds;
    }

    private Set<Integer> getProduitInvenduIds(RecapProduitVenduRequestParam requestParam) {
        StringBuilder sb = new StringBuilder();
        QuerySpec spec = buildWhereClauseForUnsold(requestParam);

        sb.append("SELECT DISTINCT p.id FROM produit p ")
                .append(" LEFT JOIN fournisseur_produit fp ON fp.produit_id = p.id ")
                .append(" LEFT JOIN rayon_produit rp ON rp.produit_id = p.id ")
                .append(" LEFT JOIN rayon r ON r.id = rp.rayon_id ")
                .append(" WHERE p.id NOT IN (")
                .append("   SELECT DISTINCT sl.produit_id FROM sales_line sl ")
                .append("   JOIN sales s ON s.id = sl.sales_id AND s.sale_date = sl.sales_sale_date ")
                .append("   WHERE COALESCE(s.canceled, false) = false ");

        LocalDate startDate = requestParam.startDate();
        LocalDate endDate = requestParam.endDate();
        if (startDate != null && endDate != null) {
            sb.append(" AND s.sale_date BETWEEN :startDate AND :endDate ");
        }
        sb.append(" ) ");
        sb.append(spec.where);

        String sql = sb.toString();
        Query q = entityManager.createNativeQuery(sql);
        spec.params.forEach(q::setParameter);
        @SuppressWarnings("unchecked")
        List<Number> rows = q.getResultList();
        Set<Integer> produitIds = new HashSet<>();
        for (Number r : rows) {
            produitIds.add(r.intValue());
        }
        return produitIds;
    }

    private List<ProduitSeuilMini> getProduitSeuilMini(RecapProduitVenduRequestParam requestParam) {
        StringBuilder sb = new StringBuilder();
        QuerySpec salesSpec = buildSalesWhereClause(requestParam);
        QuerySpec produitSpec = buildProduitWhereClause(requestParam);

        sb.append("SELECT DISTINCT p.id, p.qty_seuil_mini ").append(buildBaseFrom(salesSpec.where));

        String sql = sb + produitSpec.where + buildHavingClause(requestParam);
        Query q = entityManager.createNativeQuery(sql);
        salesSpec.params.forEach(q::setParameter);
        produitSpec.params.forEach(q::setParameter);
        @SuppressWarnings("unchecked")
        List<Object[]> rows = q.getResultList();
        List<ProduitSeuilMini> produitSeuilMinis = new ArrayList<>();
        for (Object[] r : rows) {
            Integer produitId = r[0] != null ? ((Number) r[0]).intValue() : null;
            Integer seuilMini = r[1] != null ? ((Number) r[1]).intValue() : 0;
            produitSeuilMinis.add(new ProduitSeuilMini(produitId, seuilMini));
        }
        return produitSeuilMinis;
    }

    @Override
    @Transactional(readOnly = true)
    public RecapProduitVenduSummary getRecapProduitInvenduSummary(RecapProduitVenduRequestParam requestParam) {
        QuerySpec spec = buildWhereClauseForUnsold(requestParam);
        LocalDate startDate = requestParam.startDate();
        LocalDate endDate = requestParam.endDate();

        // Sous-requête interne : un seul enregistrement par produit (GROUP BY p.id)
        // pour éviter les doublons liés aux JOINs 1→N (fournisseur_produit, rayon_produit).
        // STOCK_SUBQUERY corrélée sur p.id est valide ici car p.id est dans le GROUP BY.
        StringBuilder inner = new StringBuilder();
        inner.append("SELECT p.id,")
                .append(" ")
                .append(STOCK_SUBQUERY)
                .append(" AS stock,")
                .append(" p.cost_amount,")
                .append(" p.regular_unit_price")
                .append(" FROM produit p")
                .append(" LEFT JOIN fournisseur_produit fp ON fp.produit_id = p.id")
                .append(" LEFT JOIN rayon_produit rp ON rp.produit_id = p.id")
                .append(" LEFT JOIN rayon r ON r.id = rp.rayon_id")
                .append(" WHERE p.id NOT IN (")
                .append("   SELECT DISTINCT sl.produit_id FROM sales_line sl")
                .append("   JOIN sales s ON s.id = sl.sales_id AND s.sale_date = sl.sales_sale_date")
                .append("   WHERE COALESCE(s.canceled, false) = false");
        if (startDate != null && endDate != null) {
            inner.append(" AND s.sale_date BETWEEN :startDate AND :endDate");
        }
        inner.append(" )");
        inner.append(spec.where);
        inner.append(" GROUP BY p.id, p.cost_amount, p.regular_unit_price");

        String sql = "SELECT COUNT(*) AS total_products," + " COALESCE(SUM(inner_q.stock), 0) AS total_stock,"
                + " COALESCE(SUM(inner_q.stock * inner_q.cost_amount), 0) AS total_purchase_amount,"
                + " COALESCE(SUM(inner_q.stock * inner_q.regular_unit_price), 0) AS total_sales_amount"
                + " FROM ("
                + inner + ") inner_q";

        Query query = entityManager.createNativeQuery(sql);
        if (startDate != null && endDate != null) {
            query.setParameter("startDate", startDate);
            query.setParameter("endDate", endDate);
        }
        spec.params.forEach(query::setParameter);

        Object[] result = (Object[]) query.getSingleResult();

        return new RecapProduitVenduSummary(
                ((Number) result[0]).longValue(),
                0,
                0,
                ((Number) result[3]).longValue(),
                ((Number) result[2]).longValue(),
                ((Number) result[1]).longValue());
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportInvenduToExcel(RecapProduitVenduRequestParam requestParam) throws IOException {
        List<RecapProduitVendu> data =
                getRecapProduitInvenduReport(requestParam, Pageable.unpaged()).getContent();

        String[] headersInvendu = {
            "ID Produit", "Libellé Produit", "Code CIP", "Code EAN Laboratoire", "Rayon", "Stock actuel"
        };

        List<String[]> rows = new ArrayList<>();
        for (RecapProduitVendu dto : data) {
            rows.add(new String[] {
                String.valueOf(dto.id()),
                dto.libelle(),
                dto.codeCip(),
                dto.codeEanLaboratoire(),
                dto.rayonName(),
                String.valueOf(dto.stock())
            });
        }

        String title = "Recapitulatif des Produits Invendus";
        if (requestParam.startDate() != null && requestParam.endDate() != null) {
            DateTimeFormatter formatter = DateTimeFormatter.ofPattern("dd-MM-yyyy");
            title += " du " + requestParam.startDate().format(formatter) + " au "
                    + requestParam.endDate().format(formatter);
        }

        return excelExportService.createSimpleExcelReport(title, headersInvendu, rows);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportInvenduToCsv(RecapProduitVenduRequestParam requestParam) throws IOException {
        List<RecapProduitVendu> data =
                getRecapProduitInvenduReport(requestParam, Pageable.unpaged()).getContent();

        String[] headersInvendu = {
            "ID Produit", "Libellé Produit", "Code CIP", "Code EAN Laboratoire", "Rayon", "Stock actuel"
        };

        List<String[]> rows = new ArrayList<>();
        for (RecapProduitVendu dto : data) {
            rows.add(new String[] {
                String.valueOf(dto.id()),
                dto.libelle(),
                dto.codeCip(),
                dto.codeEanLaboratoire(),
                dto.rayonName(),
                String.valueOf(dto.stock())
            });
        }

        String title = "Recapitulatif des Produits Invendus";
        if (requestParam.startDate() != null && requestParam.endDate() != null) {
            DateTimeFormatter formatter = DateTimeFormatter.ofPattern("dd-MM-yyyy");
            title += " du " + requestParam.startDate().format(formatter) + " au "
                    + requestParam.endDate().format(formatter);
        }

        return csvExportService.createSimpleCsvReport(title, headersInvendu, rows);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportInvenduToPdf(RecapProduitVenduRequestParam requestParam) {
        Page<RecapProduitVendu> data = getRecapProduitInvenduReport(requestParam, Pageable.unpaged());
        RecapProduitVenduSummary summary = getRecapProduitInvenduSummary(requestParam);
        return recapProduitInvenduPdfService.export(data, summary, requestParam);
    }

    private record QuerySpec(String where, Map<String, Object> params) {}

    private record ProduitSeuilMini(Integer produitId, Integer seuilMini) {}
}
