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

    @Test fun compraComLimiteDisponivelContinuaDespesa() {
        val t = "Compra no cartao de credito: R$ 34,90 em IFOOD. Limite disponivel R$ 1.000,00"
        assertTrue(SmsStore.isExpenseLike(t))
        assertEquals(3490L, SmsStore.extractAmountCents(t))
        assertTrue(SmsStore.isExpenseLike("Compra aprovada R$ 20,00 no cartao final 1234. Saldo disponivel R$ 80,00"))
    }

    @Test fun avisoDeFaturaNaoEhDespesa() = assertFalse(SmsStore.isExpenseLike("Sua fatura fechou: pagamento de R$ 900,00 ate dia 10"))

    @Test fun motivoDaRejeicao() {
        assertEquals("sem valor em R$", SmsStore.rejectReason("Compra aprovada 12,50"))
        assertTrue(SmsStore.rejectReason("Aproveite cupom de R$ 10,00")!!.contains("não-compra"))
        assertEquals(null, SmsStore.rejectReason("Compra aprovada R$ 12,50 em LOJA"))
    }
}
