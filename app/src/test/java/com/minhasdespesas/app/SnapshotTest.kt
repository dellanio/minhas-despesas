package com.minhasdespesas.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class SnapshotTest {
    @Test fun cruza80() = assertEquals(80, BudgetMath.crossedLevel(70.0, 85.0, 100.0))
    @Test fun cruza100() = assertEquals(100, BudgetMath.crossedLevel(95.0, 105.0, 100.0))
    @Test fun pulaDireitoPara100() = assertEquals(100, BudgetMath.crossedLevel(10.0, 150.0, 100.0))
    @Test fun semNovoCruzamento() {
        assertEquals(0, BudgetMath.crossedLevel(85.0, 95.0, 100.0))
        assertEquals(0, BudgetMath.crossedLevel(105.0, 120.0, 100.0))
    }
    @Test fun semOrcamentoNaoAvisa() = assertEquals(0, BudgetMath.crossedLevel(0.0, 50.0, 0.0))

    @Test fun parseCompleto() {
        val d = Snapshot.parse(
            """{"ym":"2026-12","total":1200.5,"income":4000,"budget":2000,
               "cats":[{"id":"alimentacao","name":"Alimentação","budget":800,"spent":650.25}],
               "bills":[{"id":"r:a|2026-12","desc":"Aluguel","value":1500,"date":"2026-12-10","paid":false}]}"""
        )
        assertNotNull(d)
        assertEquals("2026-12", d!!.ym)
        assertEquals(650.25, d.cats[0].spent, 0.001)
        assertEquals("Aluguel", d.bills[0].desc)
        assertEquals(false, d.bills[0].paid)
    }
    @Test fun parseRecusaMesInvalido() = assertNull(Snapshot.parse("""{"ym":"dezembro"}"""))
    @Test fun parseRecusaLixo() = assertNull(Snapshot.parse("nao e json"))
    @Test fun idaEVolta() {
        val d = Snapshot.parse("""{"ym":"2026-12","total":10,"income":0,"budget":0,"cats":[],"bills":[]}""")!!
        assertEquals(d, Snapshot.parse(Snapshot.toJson(d)))
    }
}
