package com.kobe.warehouse.service.report;

import com.kobe.warehouse.repository.DashboardCARepository;
import com.kobe.warehouse.service.dto.FinancesSummaryDTO;
import com.kobe.warehouse.service.dto.dashboard.PerformanceVendeurDTO;
import com.kobe.warehouse.service.dto.report.BasketEvolutionDTO;
import com.kobe.warehouse.service.dto.report.DailyCADTO;
import com.kobe.warehouse.service.dto.report.DashboardCAEvolutionDTO;
import com.kobe.warehouse.service.dto.report.DashboardCASummaryDTO;
import com.kobe.warehouse.service.dto.report.GenericsSubstitutionDTO;
import com.kobe.warehouse.service.dto.report.PaymentMethodCADTO;
import com.kobe.warehouse.service.dto.report.ProductFamilyCADTO;
import com.kobe.warehouse.service.dto.report.RemisesAnalysisKpiDTO;
import com.kobe.warehouse.service.dto.report.TopProductDTO;
import com.kobe.warehouse.service.dto.report.TopRemiseProduitDTO;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class DashboardCAServiceImpl implements DashboardCAService {

    private final DashboardCARepository dashboardCARepository;

    public DashboardCAServiceImpl(DashboardCARepository dashboardCARepository) {
        this.dashboardCARepository = dashboardCARepository;
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'daily_' + #startDate + '_' + #endDate")
    public List<DailyCADTO> getDailySummary(LocalDate startDate, LocalDate endDate) {
        return dashboardCARepository.findDailySummary(startDate, endDate).stream()
                .map(row -> new DailyCADTO(
                        LocalDate.parse(row[0].toString().substring(0, 10)),
                        ((Number) row[1]).intValue(),
                        ((Number) row[2]).longValue(),
                        ((Number) row[3]).longValue(),
                        (BigDecimal) row[4],
                        ((Number) row[5]).longValue(),
                        ((Number) row[6]).longValue(),
                        (BigDecimal) row[7],
                        ((Number) row[8]).intValue(),
                        ((Number) row[9]).longValue(),
                        ((Number) row[10]).longValue()))
                .toList();
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'summary'")
    public DashboardCASummaryDTO getOverallSummary() {
        LocalDate today = LocalDate.now();
        LocalDate yesterday = today.minusDays(1);
        LocalDate weekStart = today.minusDays(today.getDayOfWeek().getValue() - 1);
        LocalDate lastWeekStart = weekStart.minusDays(7);
        LocalDate lastWeekEnd = weekStart.minusDays(1);
        LocalDate monthStart = today.withDayOfMonth(1);
        LocalDate lastMonthStart = monthStart.minusMonths(1);
        LocalDate lastMonthEnd = monthStart.minusDays(1);
        LocalDate yearStart = today.withDayOfYear(1);
        LocalDate lastYearStart = yearStart.minusYears(1);
        LocalDate lastYearEnd = yearStart.minusDays(1);

        // Un lundi la semaine débute aujourd'hui, un 1er du mois le mois aussi : sans ce cache local
        // la même agrégation partirait deux fois en base.
        Map<List<LocalDate>, Object[]> agregats = new HashMap<>();

        Object[] todayRow = agregat(agregats, today, today);
        Object[] yesterdayRow = agregat(agregats, yesterday, yesterday);
        Object[] weekRow = agregat(agregats, weekStart, today);
        Object[] lastWeekRow = agregat(agregats, lastWeekStart, lastWeekEnd);
        Object[] monthRow = agregat(agregats, monthStart, today);
        Object[] lastMonthRow = agregat(agregats, lastMonthStart, lastMonthEnd);
        Object[] yearRow = agregat(agregats, yearStart, today);
        Object[] lastYearRow = agregat(agregats, lastYearStart, lastYearEnd);

        return new DashboardCASummaryDTO(
                toL(todayRow[0]),
                toL(yesterdayRow[0]),
                evo(toL(todayRow[0]), toL(yesterdayRow[0])),
                toL(weekRow[0]),
                toL(lastWeekRow[0]),
                evo(toL(weekRow[0]), toL(lastWeekRow[0])),
                toL(monthRow[0]),
                toL(lastMonthRow[0]),
                evo(toL(monthRow[0]), toL(lastMonthRow[0])),
                toL(yearRow[0]),
                toL(lastYearRow[0]),
                evo(toL(yearRow[0]), toL(lastYearRow[0])),
                toI(todayRow[1]),
                toI(weekRow[1]),
                toI(monthRow[1]),
                toI(yearRow[1]),
                toBD(todayRow[2]),
                toBD(weekRow[2]),
                toBD(monthRow[2]),
                toBD(yearRow[2]),
                toBD(todayRow[3]),
                toBD(weekRow[3]),
                toBD(monthRow[3]),
                toBD(yearRow[3]));
    }

    private Object[] agregat(Map<List<LocalDate>, Object[]> cache, LocalDate startDate, LocalDate endDate) {
        return cache.computeIfAbsent(
                List.of(startDate, endDate),
                bornes -> dashboardCARepository.getPeriodAggregation(bornes.getFirst(), bornes.getLast()));
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'evolution_' + #period + '_' + #startDate + '_' + #endDate")
    public DashboardCAEvolutionDTO getEvolutionData(String period, LocalDate startDate, LocalDate endDate) {
        long totalDays = ChronoUnit.DAYS.between(startDate, endDate) + 1;
        return getEvolutionData(period, startDate, endDate, startDate.minusDays(totalDays), startDate.minusDays(1));
    }

    @Override
    @Cacheable(
            value = "dashboardCA",
            key =
                    "'evolution_' + #period + '_' + #startDate + '_' + #endDate + '_' + #previousStart + '_' + #previousEnd")
    public DashboardCAEvolutionDTO getEvolutionData(
            String period, LocalDate startDate, LocalDate endDate, LocalDate previousStart, LocalDate previousEnd) {
        List<DailyCADTO> dailyData = getDailySummary(startDate, endDate);
        List<DailyCADTO> prevDailyData = getDailySummary(previousStart, previousEnd);
        Granularite granularite = switch (period) {
            case "monthly" -> Granularite.MOIS;
            case "weekly" -> Granularite.SEMAINE;
            case null, default -> Granularite.JOUR;
        };

        // L'axe couvre toute la période, dans l'ordre : un jour (ou une semaine, un mois) sans vente y figure à 0
        // au lieu de disparaître — la vue ne contient que les journées vendues, et elle les rend du plus récent
        // au plus ancien : la courbe remontait le temps et sautait les jours de fermeture.
        Map<LocalDate, List<DailyCADTO>> courant = regrouper(dailyData, granularite);
        List<LocalDate> axe = axe(granularite, startDate, endDate, courant.keySet());
        List<Long> caPrecedent;
        if (granularite == Granularite.JOUR) {
            // Jour pour jour : la période de comparaison peut être décalée d'un an, ou d'une semaine
            long decalage = ChronoUnit.DAYS.between(previousStart, startDate);
            Map<LocalDate, Long> prevByDate =
                    prevDailyData.stream().collect(Collectors.toMap(DailyCADTO::saleDate, DailyCADTO::caNet));
            caPrecedent = axe.stream()
                    .map(d -> prevByDate.getOrDefault(d.minusDays(decalage), 0L))
                    .toList();
        } else {
            // Semaines et mois ne se correspondent pas d'une période à l'autre : alignés par rang
            Map<LocalDate, List<DailyCADTO>> precedent = regrouper(prevDailyData, granularite);
            List<LocalDate> axePrecedent = axe(granularite, previousStart, previousEnd, precedent.keySet());
            caPrecedent = new ArrayList<>(axe.size());
            for (int i = 0; i < axe.size(); i++) {
                caPrecedent.add(i < axePrecedent.size() ? sommeCa(precedent.get(axePrecedent.get(i))) : 0L);
            }
        }
        boolean plusieursAnnees = axe.getFirst().getYear() != axe.getLast().getYear();
        long jours = ChronoUnit.DAYS.between(startDate, endDate) + 1;
        return new DashboardCAEvolutionDTO(
                axe.stream()
                        .map(d -> libelle(granularite, d, jours, plusieursAnnees))
                        .toList(),
                axe.stream().map(d -> sommeCa(courant.get(d))).toList(),
                caPrecedent,
                axe.stream()
                        .map(d -> courant.getOrDefault(d, List.of()).stream()
                                .mapToInt(DailyCADTO::nbTransactions)
                                .sum())
                        .toList(),
                granularite.code);
    }

    private enum Granularite {
        JOUR("daily"),
        SEMAINE("weekly"),
        MOIS("monthly");

        private final String code;

        Granularite(String code) {
            this.code = code;
        }

        /**
         * Premier jour du groupe d'une date : elle-même, le lundi de sa semaine ISO, le 1er du mois. Une semaine
         * à cheval sur deux années reste une seule semaine (le 1er janvier 2027, un vendredi, est dans celle du
         * lundi 28 décembre 2026).
         */
        LocalDate debut(LocalDate date) {
            return switch (this) {
                case JOUR -> date;
                case SEMAINE -> date.with(java.time.DayOfWeek.MONDAY);
                case MOIS -> date.withDayOfMonth(1);
            };
        }

        LocalDate suivant(LocalDate debut) {
            return switch (this) {
                case JOUR -> debut.plusDays(1);
                case SEMAINE -> debut.plusWeeks(1);
                case MOIS -> debut.plusMonths(1);
            };
        }
    }

    private static Map<LocalDate, List<DailyCADTO>> regrouper(List<DailyCADTO> journees, Granularite granularite) {
        return journees.stream().collect(Collectors.groupingBy(d -> granularite.debut(d.saleDate())));
    }

    /** Tous les groupes de la période, plus ceux des données qui en sortiraient, dans l'ordre chronologique. */
    private static List<LocalDate> axe(
            Granularite granularite, LocalDate debut, LocalDate fin, java.util.Set<LocalDate> presents) {
        java.util.TreeSet<LocalDate> axe = new java.util.TreeSet<>(presents);
        for (LocalDate d = granularite.debut(debut); !d.isAfter(fin); d = granularite.suivant(d)) {
            axe.add(d);
        }
        return new ArrayList<>(axe);
    }

    private static long sommeCa(List<DailyCADTO> journees) {
        return journees == null
                ? 0L
                : journees.stream().mapToLong(DailyCADTO::caNet).sum();
    }

    private static final Locale FR = Locale.FRENCH;

    /**
     * Libellé d'un point : « sam. 5 déc. » sur une semaine, « 5 déc. » au-delà ; « sem. du 28 sept. » ;
     * « déc. », l'année ajoutée quand la période en couvre plusieurs (« déc. 2025 »).
     */
    private static String libelle(Granularite granularite, LocalDate debut, long jours, boolean plusieursAnnees) {
        String annee = plusieursAnnees ? " yyyy" : "";
        return switch (granularite) {
            case JOUR -> debut.format(DateTimeFormatter.ofPattern((jours <= 7 ? "EEE d MMM" : "d MMM") + annee, FR));
            case SEMAINE -> "sem. du " + debut.format(DateTimeFormatter.ofPattern("d MMM" + annee, FR));
            case MOIS -> debut.format(DateTimeFormatter.ofPattern("MMM" + annee, FR));
        };
    }

    @Override
    public DashboardCAEvolutionDTO getEvolutionHoraire(LocalDate jour, LocalDate jourReference, LocalTime heureLimite) {
        Map<Integer, Object[]> courant = parHeure(dashboardCARepository.findCaParHeure(jour));
        Map<Integer, Object[]> reference = parHeure(dashboardCARepository.findCaParHeure(jourReference));
        List<Integer> heures = new ArrayList<>(courant.keySet());
        heures.addAll(reference.keySet());
        if (heureLimite != null) {
            heures.removeIf(h -> h > heureLimite.getHour());
        }
        if (heures.isEmpty()) {
            return new DashboardCAEvolutionDTO(List.of(), List.of(), List.of(), List.of(), "hourly");
        }
        int premiere = Collections.min(heures);
        int derniere = heureLimite != null ? heureLimite.getHour() : Collections.max(heures);
        List<String> labels = new ArrayList<>();
        List<Long> ca = new ArrayList<>();
        List<Long> caReference = new ArrayList<>();
        List<Integer> transactions = new ArrayList<>();
        for (int h = premiere; h <= derniere; h++) {
            labels.add(h + " h");
            ca.add(courant.containsKey(h) ? toL(courant.get(h)[1]) : 0L);
            caReference.add(reference.containsKey(h) ? toL(reference.get(h)[1]) : 0L);
            transactions.add(courant.containsKey(h) ? toI(courant.get(h)[2]) : 0);
        }
        return new DashboardCAEvolutionDTO(labels, ca, caReference, transactions, "hourly");
    }

    private static Map<Integer, Object[]> parHeure(List<Object[]> lignes) {
        Map<Integer, Object[]> parHeure = new HashMap<>();
        lignes.forEach(ligne -> parHeure.put(((Number) ligne[0]).intValue(), ligne));
        return parHeure;
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'payment_' + #startDate + '_' + #endDate")
    public List<PaymentMethodCADTO> getPaymentMethodDistribution(LocalDate startDate, LocalDate endDate) {
        return dashboardCARepository.findPaymentMethodDistribution(startDate, endDate).stream()
                .map(row -> new PaymentMethodCADTO(
                        LocalDate.parse(row[0].toString().substring(0, 10)),
                        (String) row[1],
                        (String) row[2],
                        ((Number) row[3]).intValue(),
                        ((Number) row[4]).longValue(),
                        (BigDecimal) row[5]))
                .toList();
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'families_' + #startDate + '_' + #endDate")
    public List<ProductFamilyCADTO> getProductFamilyDistribution(LocalDate startDate, LocalDate endDate) {
        return dashboardCARepository.findProductFamilyDistribution(startDate, endDate).stream()
                .map(row -> new ProductFamilyCADTO(
                        LocalDate.parse(row[0].toString().substring(0, 10)),
                        (String) row[1],
                        ((Number) row[2]).intValue(),
                        ((Number) row[3]).longValue(),
                        ((Number) row[4]).longValue(),
                        ((Number) row[5]).longValue(),
                        (BigDecimal) row[6],
                        ((Number) row[7]).intValue()))
                .toList();
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'top_products_' + #startDate + '_' + #endDate + '_' + #limit")
    public List<TopProductDTO> getTopProducts(LocalDate startDate, LocalDate endDate, Integer limit) {
        return dashboardCARepository.findTopProducts(startDate, endDate, Objects.requireNonNullElse(limit, 10)).stream()
                .map(row -> new TopProductDTO(
                        LocalDate.parse(row[0].toString().substring(0, 10)),
                        ((Number) row[1]).intValue(),
                        (String) row[2],
                        (String) row[3],
                        ((Number) row[4]).longValue(),
                        ((Number) row[5]).intValue(),
                        ((Number) row[6]).intValue(),
                        (BigDecimal) row[7]))
                .toList();
    }

    @Override
    @Cacheable(value = "dashboardCA", key = "'basket_evolution'")
    public BasketEvolutionDTO getBasketEvolution() {
        List<Object[]> rows = dashboardCARepository.findBasketEvolutionMonthly();

        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("MMM yyyy", Locale.FRENCH);
        List<String> labels = new ArrayList<>();
        List<BigDecimal> values = new ArrayList<>();

        for (Object[] row : rows) {
            int yr = ((Number) row[0]).intValue();
            int mo = ((Number) row[1]).intValue();
            BigDecimal basket = row[2] != null ? new BigDecimal(row[2].toString()) : BigDecimal.ZERO;
            labels.add(YearMonth.of(yr, mo).atDay(1).format(fmt));
            values.add(basket);
        }

        BigDecimal currentValue = values.isEmpty() ? BigDecimal.ZERO : values.getLast();
        BigDecimal previousValue = values.size() > 1 ? values.get(values.size() - 2) : BigDecimal.ZERO;
        BigDecimal evolutionAmount = currentValue.subtract(previousValue);
        BigDecimal evolutionPct = BigDecimal.ZERO;
        if (previousValue.compareTo(BigDecimal.ZERO) != 0) {
            evolutionPct =
                    evolutionAmount.multiply(BigDecimal.valueOf(100)).divide(previousValue, 2, RoundingMode.HALF_UP);
        }

        String bestLabel = "";
        BigDecimal bestValue = BigDecimal.ZERO;
        for (int i = 0; i < values.size(); i++) {
            if (values.get(i).compareTo(bestValue) > 0) {
                bestValue = values.get(i);
                bestLabel = labels.get(i);
            }
        }

        BigDecimal trend6MPct = BigDecimal.ZERO;
        if (values.size() >= 6) {
            int n = values.size();
            BigDecimal recentAvg = values.subList(n - 3, n).stream()
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
            BigDecimal olderAvg = values.subList(n - 6, n - 3).stream()
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
            if (olderAvg.compareTo(BigDecimal.ZERO) != 0) {
                trend6MPct = recentAvg
                        .subtract(olderAvg)
                        .multiply(BigDecimal.valueOf(100))
                        .divide(olderAvg, 2, RoundingMode.HALF_UP);
            }
        }

        return new BasketEvolutionDTO(
                labels,
                values,
                currentValue,
                previousValue,
                evolutionPct,
                evolutionAmount,
                bestLabel,
                bestValue,
                trend6MPct);
    }

    @Override
    public FinancesSummaryDTO getSummaryFinances() {
        return new FinancesSummaryDTO(
                dashboardCARepository.getDetteFournisseur(),
                dashboardCARepository.getCreanceTiersPayant(),
                dashboardCARepository.getNbEcheancesEnRetard(),
                dashboardCARepository.getNbFacturesImpayees());
    }

    @Override
    @Transactional
    @CacheEvict(value = "dashboardCA", allEntries = true)
    public void refreshViews() {
        dashboardCARepository.refreshViews();
    }

    @Override
    public List<PerformanceVendeurDTO> getSalesByStaff(LocalDate startDate, LocalDate endDate) {
        return dashboardCARepository.findSalesByStaff(startDate, endDate).stream()
                .map(row -> new PerformanceVendeurDTO(
                        ((Number) row[0]).longValue(),
                        (String) row[1],
                        ((Number) row[2]).intValue(),
                        ((Number) row[3]).longValue(),
                        ((Number) row[4]).longValue(),
                        row[5] != null ? ((Number) row[5]).doubleValue() : 0.0))
                .toList();
    }

    @Override
    public GenericsSubstitutionDTO getGenericsSubstitution(LocalDate startDate, LocalDate endDate) {
        Object[] row = dashboardCARepository.findGenericsSubstitutionStats(startDate, endDate);
        return new GenericsSubstitutionDTO(
                toL(row[0]), toL(row[1]), toL(row[2]), toL(row[3]), toL(row[4]), toL(row[5]));
    }

    @Override
    public RemisesAnalysisKpiDTO getRemisesKpi(LocalDate startDate, LocalDate endDate) {
        Object[] row = dashboardCARepository.findRemisesKpi(startDate, endDate);
        return new RemisesAnalysisKpiDTO(
                toL(row[0]),
                toL(row[1]),
                row[2] != null ? ((Number) row[2]).doubleValue() : 0.0,
                toI(row[3]),
                toI(row[4]));
    }

    @Override
    public List<TopRemiseProduitDTO> getRemisesTopProducts(LocalDate startDate, LocalDate endDate, int limit) {
        return dashboardCARepository.findRemisesTopProducts(startDate, endDate, limit).stream()
                .map(row -> new TopRemiseProduitDTO((String) row[0], toL(row[1]), toI(row[2])))
                .toList();
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private BigDecimal evo(Long current, Long previous) {
        if (previous == null || previous == 0) return BigDecimal.ZERO;
        if (current == null) return BigDecimal.valueOf(-100);
        return BigDecimal.valueOf((current - previous) * 100.0 / previous).setScale(2, RoundingMode.HALF_UP);
    }

    private static Long toL(Object o) {
        return o != null ? ((Number) o).longValue() : 0L;
    }

    private static Integer toI(Object o) {
        return o != null ? ((Number) o).intValue() : 0;
    }

    private static BigDecimal toBD(Object o) {
        return o instanceof BigDecimal bd ? bd : BigDecimal.ZERO;
    }
}
