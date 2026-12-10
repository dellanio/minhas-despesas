package com.minhasdespesas.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SmsStoreTest {
    @Test fun valorSimples() = assertEquals(4590L, SmsStore.extractAmountCents("Compra aprovada R$ 45,90 em PADARIA"))

    @Test fun valorComMilhar() = assertEquals(123456L, SmsStore.extractAmountCents("Compra de R$ 1.234,56 no cartao final 1234"))

    @Test fun ignoraLimiteESaldo() =
        assertEquals(1000L, SmsStore.extractAmountCents("Limite disponivel R$ 5.000,00. Compra R$ 10,00"))

    @Test fun semValor() = assertEquals(0L, SmsStore.extractAmountCents("Seu codigo e 123456"))

    @Test fun compraEhDespesa() = assertTrue(SmsStore.isExpenseLike("Compra aprovada no cartao final 1234 R$ 50,00"))

    @Test fun pixRecebidoNaoEhDespesa() = assertFalse(SmsStore.isExpenseLike("Voce recebeu um Pix de R$ 100,00"))

    @Test fun compraRecusadaNaoEhDespesa() = assertFalse(SmsStore.isExpenseLike("Compra recusada R$ 80,00 no cartao final 1234"))

    @Test fun promocaoNaoEhDespesa() = assertFalse(SmsStore.isExpenseLike("Aproveite! Pedido com desconto de R$ 20,00 e cupom"))

    @Test fun looksFinancial() {
        assertTrue(SmsStore.looksFinancial("Pago R$ 10,00"))
        assertFalse(SmsStore.looksFinancial("Ola, tudo bem?"))
    }

    @Test fun espacoSemQuebraDoBanco() {
        val t = "Compra aprovada R$\u00A045,90 no cartao final 1234"
        assertTrue(SmsStore.looksFinancial(t))
        assertEquals(4590L, SmsStore.extractAmountCents(t))
        assertTrue(SmsStore.isExpenseLike("Compra\u00A0aprovada R$\u202F45,90"))
    }
}
