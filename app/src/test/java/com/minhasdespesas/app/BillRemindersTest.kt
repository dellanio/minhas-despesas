package com.minhasdespesas.app

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class BillRemindersTest {
    private fun bill(id: String, date: String, paid: Boolean = false, value: Double = 100.0) =
        Snapshot.Bill(id, "Conta $id", value, date, paid)

    private val today = LocalDate.of(2026, 12, 9)

    @Test fun hojeEAmanha() {
        val r = BillReminders.due(listOf(bill("a", "2026-12-09"), bill("b", "2026-12-10"), bill("c", "2026-12-11")), today)
        assertEquals(listOf("a" to 0, "b" to 1), r.map { it.bill.id to it.inDays })
    }

    @Test fun ignoraPagasEAtrasadasEValorZero() {
        val r = BillReminders.due(listOf(bill("p", "2026-12-10", paid = true), bill("o", "2026-12-08"), bill("z", "2026-12-10", value = 0.0)), today)
        assertEquals(0, r.size)
    }

    @Test fun viradaDeMesEAno() {
        val r = BillReminders.due(listOf(bill("n", "2027-01-01")), LocalDate.of(2026, 12, 31))
        assertEquals(listOf("n" to 1), r.map { it.bill.id to it.inDays })
    }

    @Test fun dataInvalidaNaoQuebra() {
        assertEquals(0, BillReminders.due(listOf(bill("x", "31/12/2026"), bill("y", "")), today).size)
    }
}
