package com.minhasdespesas.app

import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SummaryWidgetTest {
    private val now = YearMonth.of(2026, 12)
    private fun data(ym: String = "2026-12", total: Double = 850.0, income: Double = 0.0, budget: Double = 0.0) =
        Snapshot.Data(ym, total, income, budget, emptyList(), emptyList())

    @Test fun semDados() {
        val (t, a, s) = SummaryWidget.texts(null, now)
        assertEquals("Minhas Despesas", t); assertEquals("—", a); assertTrue(s.contains("Abra o app"))
    }

    @Test fun mesDesatualizado() {
        val (t, a, s) = SummaryWidget.texts(data(ym = "2026-11"), now)
        assertEquals("Despesas em dezembro", t); assertEquals("—", a); assertTrue(s.contains("atualizar"))
    }

    @Test fun comOrcamentoRestante() {
        val (_, a, s) = SummaryWidget.texts(data(total = 850.0, budget = 1000.0), now)
        assertTrue(a.contains("850,00")); assertTrue(s.startsWith("85% do orçamento")); assertTrue(s.contains("restam")); assertTrue(s.contains("150,00"))
    }

    @Test fun orcamentoEstourado() {
        val (_, _, s) = SummaryWidget.texts(data(total = 1200.0, budget = 1000.0), now)
        assertTrue(s.startsWith("120% do orçamento")); assertTrue(s.contains("estourou")); assertTrue(s.contains("200,00"))
    }

    @Test fun semOrcamentoUsaReceita() {
        val (_, _, s) = SummaryWidget.texts(data(total = 300.0, income = 1000.0), now)
        assertTrue(s.contains("Receitas")); assertTrue(s.contains("700,00"))
    }
}
