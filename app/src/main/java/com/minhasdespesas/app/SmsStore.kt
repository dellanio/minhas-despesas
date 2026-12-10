package com.minhasdespesas.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.math.abs
import kotlin.math.roundToLong

/** Fila local de SMS e notificacoes financeiras ainda nao processados pelo app, com deduplicacao persistente. */
object SmsStore {
    private const val PREFS = "sms_store"
    private const val KEY = "pending"
    private const val KEY_DISMISSED = "dismissed"
    private const val KEY_RECENT = "recent_captured"
    private val MONEY = Regex("(?:R\\$|\\bBRL)\\s*\\d", RegexOption.IGNORE_CASE)
    private val FIRST_AMOUNT = Regex(
        "(?:R\\$|\\bBRL)\\s*(\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d+,\\d{2}|\\d+(?:\\.\\d{2})?)(?![\\d,])",
        RegexOption.IGNORE_CASE
    )

    private val BUY = Regex(
        "compra|d[eé]bito|pagamento|pago\\b|pagou|pix|transfer[eê]ncia|saque|aprovad|" +
        "transa[cç][aã]o|lan[cç]amento|utiliza[cç][aã]o|movimenta[cç][aã]o|" +
        "cobran[cç]a|cobrado|debitado|gasto|consumo|aquisi[cç][aã]o|" +
        "pedido\\s+(?:confirmad|realizad|efetuad|conclu[ií]d|finalizad|pago)|" +
        "(?:viagem|corrida)\\s+(?:finalizad|conclu[ií]d|encerrad|total)|sua\\s+(?:viagem|corrida)|" +
        "recibo|comprovante|nota\\s+fiscal|assinatura|renova[cç][aã]o|" +
        "recarga\\s+(?:realizad|confirmad|efetuad|feita)|estacionamento|ped[aá]gio|" +
        "valor\\s+(?:pago|total|cobrado)|(?:visa|mastercard|elo|hipercard|amex)\\b|" +
        "cart[aã]o\\s+(?:de\\s+)?(?:cr[eé]dito|d[eé]bito)|final\\s+\\d{4}|[•*]{4}\\s*\\d{4}",
        RegexOption.IGNORE_CASE
    )

    private val SKIP = Regex(
        "recusad|negad|n[aã]o autoriz|n[aã]o aprovad|n[aã]o realiz|" +
        "estorn|cancelad|devolu|reembols|" +
        "voc[eê]\\s+recebeu|recebeu\\s+(?:um|uma|r\\$|pix|transfer)|" +
        "recebid[oa]\\s+(?:pix|transfer|via\\s+pix|em\\s+conta)|" +
        "(?:pix|transfer[eê]ncia|dep[oó]sito|valor|cr[eé]dito|dinheiro|cashback|sal[aá]rio)\\s+recebid|" +
        "cr[eé]dito\\s+em\\s+conta|dep[oó]sito|" +
        "(?:sua|nova)\\s+fatura|fatura\\s+(?:fechou|fechada|vence|vencer|dispon|atual|aberta)|c[oó]digo|token|senha|bloquead|extrato|" +
        "pedido\\s+(?:enviad|entreg)|saiu\\s+para\\s+entrega|motorista\\s+a\\s+caminho|" +
        "cupom|cupons|oferta|promo[cç][aã]o|aproveite|a\\s+partir\\s+de|ganhe|gr[aá]tis|" +
        "empr[eé]stimo|pr[eé]-aprovad|simule|concorra|sorteio|imperd[ií]vel|expira|" +
        "s[oó]\\s+hoje|pe[cç]a\\s+seu|solicite|desconto\\s+de|de\\s+desconto|\\boff\\b|" +
        "black\\s+friday|no\\s+carrinho",
        RegexOption.IGNORE_CASE
    )

    /** Bancos costumam escrever "R$\u00A025,00" (espaço sem quebra); \s do regex não pega esse caractere. */
    fun normalize(s: String): String =
        s.replace(Regex("[\\u00A0\\u1680\\u2000-\\u200B\\u202F\\u205F\\u3000\\uFEFF]"), " ").replace(Regex("\\s+"), " ").trim()

    fun looksFinancial(body: String): Boolean = MONEY.containsMatchIn(normalize(body))

    fun isExpenseLike(body: String): Boolean {
        val b = normalize(body)
        return BUY.containsMatchIn(b) && !SKIP.containsMatchIn(b)
    }

    /** Motivo legível pelo qual o texto não vira despesa (null = vira). Usado no diagnóstico de notificações. */
    fun rejectReason(text: String): String? {
        val b = normalize(text)
        if (!MONEY.containsMatchIn(b)) return "sem valor em R$"
        SKIP.find(b)?.let { return "contém \"${it.value.trim()}\" (tratado como não-compra)" }
        if (!BUY.containsMatchIn(b)) return "não tem palavra de compra (compra, débito, pagamento, pix...)"
        if (extractAmountCents(b) <= 0L) return "valor não reconhecido"
        return null
    }

    fun extractAmountCents(text: String): Long {
        val body = normalize(text)
        for (m in FIRST_AMOUNT.findAll(body)) {
            val before = body.substring((m.range.first - 30).coerceAtLeast(0), m.range.first)
            if (Regex("limite|saldo|dispon", RegexOption.IGNORE_CASE).containsMatchIn(before)) continue
            val raw = m.groupValues[1]
            val clean = if (raw.contains(',')) raw.replace(".", "").replace(',', '.') else raw
            val v = clean.toDoubleOrNull() ?: continue
            if (v > 0.0) return (v * 100.0).roundToLong()
        }
        return 0L
    }

    /**
     * Adiciona na fila caso nao seja uma duplicata recente (mesmo texto em 10min,
     * mesmo app + mesmo valor em 2min, ou entre apps/canais diferentes com mesmo valor em 90s).
     * Retorna o itemId gerado, ou null se descartado como duplicata.
     */
    @Synchronized
    fun add(ctx: Context, from: String, body: String, ts: Long, source: String = "sms", pkg: String = ""): String? {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val normBody = normalize(body)
        val bodyHash = ExpenseClassifier.smsHash(normBody)
        val cents = extractAmountCents(normBody)
        val senderKey = pkg.ifBlank { from.trim().lowercase() }

        val recentArr = try { JSONArray(sp.getSecret(KEY_RECENT, "[]")) } catch (_: Exception) { JSONArray() }
        val prunedRecent = JSONArray()
        var isDup = false

        for (i in 0 until recentArr.length()) {
            val r = recentArr.optJSONObject(i) ?: continue
            val rTs = r.optLong("ts", 0L)
            val age = abs(ts - rTs)
            if (age > 15 * 60 * 1000L) continue
            prunedRecent.put(r)

            val rHash = r.optString("hash")
            val rCents = r.optLong("cents", 0L)
            val rSender = r.optString("sender")

            // 1. Texto identico em ate 10 minutos
            if (rHash == bodyHash && age < 10 * 60 * 1000L) {
                isDup = true
            }
            // 2. Mesmo app/remetente + mesmo valor exato em ate 2 minutos (ex: resumo + detalhe ou update da notificacao)
            else if (cents > 0L && rCents == cents && senderKey.isNotEmpty() && rSender == senderKey && age < 120_000L) {
                isDup = true
            }
            // 3. Apps/canais diferentes (ex: Carteira Google/Samsung + App do Banco, ou Push + SMS) com mesmo valor em ate 90s
            else if (cents > 0L && rCents == cents && age < 90_000L) {
                isDup = true
            }
        }

        if (isDup) {
            sp.edit().putSecret(KEY_RECENT, prunedRecent.toString()).commit()
            return null
        }

        prunedRecent.put(
            JSONObject()
                .put("ts", ts)
                .put("hash", bodyHash)
                .put("cents", cents)
                .put("sender", senderKey)
        )

        val itemId = "n_${ts.toString(36)}_${UUID.randomUUID().toString().replace("-", "").take(6)}"
        val arr = try { JSONArray(sp.getSecret(KEY, "[]")) } catch (_: Exception) { JSONArray() }
        arr.put(
            JSONObject()
                .put("id", itemId)
                .put("from", from)
                .put("pkg", pkg)
                .put("body", normBody)
                .put("ts", ts)
                .put("source", source)
        )
        val trimmed = if (arr.length() > 500) {
            val t = JSONArray()
            for (i in arr.length() - 500 until arr.length()) t.put(arr.get(i))
            t
        } else arr

        sp.edit()
            .putSecret(KEY, trimmed.toString())
            .putSecret(KEY_RECENT, prunedRecent.toString())
            .commit()
        return itemId
    }

    @Synchronized
    fun markDismissed(ctx: Context, itemId: String, body: String, ts: Long) {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val pending = try { JSONArray(sp.getSecret(KEY, "[]")) } catch (_: Exception) { JSONArray() }
        val kept = JSONArray()
        for (i in 0 until pending.length()) {
            val obj = pending.optJSONObject(i) ?: continue
            if (obj.optString("id") != itemId) kept.put(obj)
        }
        val dismissed = try { JSONArray(sp.getSecret(KEY_DISMISSED, "[]")) } catch (_: Exception) { JSONArray() }
        dismissed.put(
            JSONObject()
                .put("id", itemId)
                .put("body", body)
                .put("ts", ts)
        )
        sp.edit()
            .putSecret(KEY, kept.toString())
            .putSecret(KEY_DISMISSED, dismissed.toString())
            .commit()
    }

    @Synchronized
    fun takeDismissed(ctx: Context): String {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val s = sp.getSecret(KEY_DISMISSED, "[]") ?: "[]"
        sp.edit().putSecret(KEY_DISMISSED, "[]").commit()
        return s
    }

    @Synchronized
    fun takeAll(ctx: Context): String {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val s = sp.getSecret(KEY, "[]") ?: "[]"
        sp.edit().putSecret(KEY, "[]").commit()
        return s
    }
}
