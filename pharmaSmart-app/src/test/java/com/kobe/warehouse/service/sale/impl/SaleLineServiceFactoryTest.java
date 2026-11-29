package com.kobe.warehouse.service.sale.impl;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;

import com.kobe.warehouse.domain.enumeration.TypeVente;
import org.junit.jupiter.api.Test;

class SaleLineServiceFactoryTest {

    @Test
    void factoryAlwaysReturnsItsConfiguredService() {
        SalesLineServiceBaseImpl lineService = mock(SalesLineServiceBaseImpl.class);
        SaleLineServiceFactory factory = new SaleLineServiceFactory(lineService);

        assertSame(lineService, factory.getService(TypeVente.CashSale));
        assertSame(lineService, factory.getService(TypeVente.ThirdPartySales));
        assertSame(lineService, factory.getService(TypeVente.VenteDepot));
        assertSame(lineService, factory.getService(null));
    }
}
