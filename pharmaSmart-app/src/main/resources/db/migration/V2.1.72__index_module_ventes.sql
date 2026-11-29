-- Index du module de ventes.

create index if not exists sales_line_vente_idx on sales_line (sales_id, sales_sale_date);

create index if not exists payment_transaction_vente_idx
    on payment_transaction (sale_id, sale_date)
    where sale_id is not null;

create index if not exists third_party_sale_line_vente_idx on third_party_sale_line (sale_id, sale_sale_date);

create index if not exists differe_payment_item_vente_idx on differe_payment_item (sale_id, sale_sale_date);

create index if not exists vente_prescripteur_sales_idx on vente_prescripteur (sales_id, sales_date);

create index if not exists retour_depot_vente_idx
    on retour_depot (vente_depot_id, vente_depot_date)
    where vente_depot_id is not null;

create index if not exists sales_vente_annulee_idx
    on sales (canceled_sale_id, canceled_sale_date)
    where canceled_sale_id is not null;

-- 2. Client
create index if not exists sales_customer_idx on sales (customer_id) where customer_id is not null;

-- 3. Index peu sélectifs remplacés par des index partiels
drop index if exists vente_dtype_index;
drop index if exists vente_statut_index;
drop index if exists vente_ca_index;
drop index if exists vente_imported_index;
drop index if exists vente_to_ignore_index;
drop index if exists vente_payment_status_index;

-- Ventes en cours (mises en attente, préventes, devis) : une poignée parmi des centaines de milliers.
create index if not exists sales_en_cours_idx
    on sales (sale_date)
    where statut not in ('CLOSED', 'CANCELED');

-- Clients ayant des différés (règlement des différés, solde d'un client).
create index if not exists sales_differe_client_idx on sales (customer_id) where differe;

-- Ventes dépôt (liste des ventes dépôt, avec ou sans période).
create index if not exists sales_vente_depot_idx on sales (sale_date) where ca = 'CA_DEPOT';


drop index if exists pt_categorie_ca_id_index;
drop index if exists pt_type_transaction_index;

create index if not exists payment_transaction_caisse_idx on payment_transaction (cash_register_id);

create index if not exists sales_caisse_idx on sales (cash_register_id) where cash_register_id is not null;

-- Règlements fournisseurs d'une commande (BFR, tableau de bord), et contrôle de clé étrangère à la
-- suppression d'une commande.
create index if not exists payment_transaction_commande_idx
    on payment_transaction (commande_id, commande_order_date)
    where commande_id is not null;

-- Règlements d'une facture tiers payant (InvoicePayment), et contrôle de clé étrangère à la suppression d'une
-- facture.
create index if not exists payment_transaction_facture_idx
    on payment_transaction (facture_tierspayant_id, facture_tierspayant_invoice_date)
    where facture_tierspayant_id is not null;
