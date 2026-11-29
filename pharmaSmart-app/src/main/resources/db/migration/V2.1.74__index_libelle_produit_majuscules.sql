

create index if not exists produit_libelle_majuscule_prefixe_idx on produit (upper(libelle) text_pattern_ops);
