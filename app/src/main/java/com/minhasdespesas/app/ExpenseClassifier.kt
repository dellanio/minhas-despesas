package com.minhasdespesas.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.util.Calendar
import java.util.Locale
import kotlin.math.roundToLong

/** Classifica valor, data, parcelas, estabelecimento e categoria/subcategoria para notificacao e sync em background. */
object ExpenseClassifier {
    private const val PREFS = "classifier_cache"
    private const val KEY_MERCHANTS = "merchants"
    private const val KEY_CATS = "cats"

    data class Suggestion(
        val value: Double,
        val valueFormatted: String,
        val desc: String,
        val date: String,
        val catId: String,
        val subId: String,
        val categoryLabel: String,
        val bank: String,
        val mkey: String,
        val originLabel: String,
        val installmentCurrent: Int = 0,
        val installmentTotal: Int = 0,
        val installmentValue: Double = 0.0,
        val totalValue: Double = 0.0
    )

    private data class CatSelection(val catId: String, val subId: String, val label: String)
    private data class CatRule(val catId: String, val subSlug: String, val defaultLabel: String, val re: Regex)

    private val STOP_WORDS = setOf(
        "ltda", "me", "eireli", "sa", "br", "com", "www", "de", "da", "do", "dos", "das",
        "e", "sao", "paulo", "rio", "janeiro", "bh", "comercio", "pix", "loja", "filial"
    )

    private val AMOUNT_RE = Regex(
        "(?:R\\$|\\bBRL)\\s*(\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d+,\\d{2}|\\d+(?:\\.\\d{2})?)(?![\\d,])",
        RegexOption.IGNORE_CASE
    )

    private val PARC_X_DE_RE = Regex(
        "\\b(\\d{1,2})\\s*x\\s+de\\s+(?:R\\$|BRL)\\s*(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+,\\d{2}|\\d+(?:\\.\\d{2})?)",
        RegexOption.IGNORE_CASE
    )
    private val PARC_EM_X_RE = Regex(
        "(?:\\bem|parcelad[oa]\\s+em)\\s*(\\d{1,2})\\s*x\\b",
        RegexOption.IGNORE_CASE
    )
    private val PARC_SLASH_RE = Regex(
        "parc(?:ela)?\\s*(\\d{1,2})\\s*/\\s*(\\d{1,2})\\b",
        RegexOption.IGNORE_CASE
    )

    private val STOP_LOOKAHEAD =
        "(?=\\s+(?:para o cart|para cart|no cart|no valor|por R\\$|de R\\$|R\\$|em \\d{1,2}\\s*x|parcelad|cart[aã]o|com o cart|" +
        "com (?:visa|master|elo|amex|hiper)|final \\d|em \\d{1,2}/|dia \\d|[aà]s \\d|hoje|limite|saldo|foi )|(?:\\s*[.;,](?:\\s|$))|$)"

    private val BAD_DESC = Regex(
        "^(?:seu|sua|meu|minha|cart[aã]o|foi|aprovad|confirmad|realizad|efetuad|conclu|finaliz|" +
        "valor|total|(?:o\\s+|a\\s+)?pedido|compra|pagamento|pix|novo|nova|visa|mastercard|elo|" +
        "hipercard|sua\\s+viagem|sua\\s+corrida|\\d+\\s*x)\\b",
        RegexOption.IGNORE_CASE
    )

    private val RULES = listOf(
        CatRule("alimentacao", "delivery", "🍽️ Alimentação › Delivery", Regex("ifood|rappi|ze delivery|aiqfome", RegexOption.IGNORE_CASE)),
        CatRule("alimentacao", "supermercado", "🍽️ Alimentação › Supermercado", Regex("mercado(?! ?livre|pago)|supermerc|atacad|assa[ií]|carrefour|p[aã]o de a[cç]|hortifr|a[cç]ougue|sacol[aã]o", RegexOption.IGNORE_CASE)),
        CatRule("alimentacao", "padaria", "🍽️ Alimentação › Padaria", Regex("padaria|panific|confeit", RegexOption.IGNORE_CASE)),
        CatRule("alimentacao", "restaurante", "🍽️ Alimentação › Restaurante", Regex("restaur|burger|pizz|sushi|churrasc|bistr|outback|mc ?donald|subway|lanchon|grill|cozinha|madero", RegexOption.IGNORE_CASE)),
        CatRule("transporte", "uber-99", "🚌 Transporte › Uber/99", Regex("uber|\\b99\\b|99app|99 ?pop|cabify|indriver", RegexOption.IGNORE_CASE)),
        CatRule("transporte", "onibus-metro", "🚌 Transporte › Ônibus/Metrô", Regex("metr[oô]|[oô]nibus|bilhete [uú]nico|sptrans|riocard", RegexOption.IGNORE_CASE)),
        CatRule("transporte", "passagens", "🚌 Transporte › Passagens", Regex("latam|gol linhas|azul linhas|rodovi[aá]ria|clickbus|buser", RegexOption.IGNORE_CASE)),
        CatRule("carro", "combustivel", "🚗 Carro › Combustível", Regex("posto|combust|shell|ipiranga|petrobr|br mania", RegexOption.IGNORE_CASE)),
        CatRule("carro", "estacionamento", "🚗 Carro › Estacionamento", Regex("estacion|estapar|parking|zona azul", RegexOption.IGNORE_CASE)),
        CatRule("carro", "pedagio", "🚗 Carro › Pedágio", Regex("ped[aá]gio|sem parar|conectcar|veloe", RegexOption.IGNORE_CASE)),
        CatRule("carro", "lavagem", "🚗 Carro › Lavagem", Regex("lava ?(jato|car|r[aá]pido)|lavagem", RegexOption.IGNORE_CASE)),
        CatRule("saude", "farmacia", "💊 Saúde › Farmácia", Regex("farm|drogar|droga|raia|pacheco|panvel|drogasil|pague menos", RegexOption.IGNORE_CASE)),
        CatRule("saude", "academia", "💊 Saúde › Academia", Regex("smart ?fit|academia|bluefit|bodytech|selfit|gympass|wellhub|totalpass", RegexOption.IGNORE_CASE)),
        CatRule("saude", "exames", "💊 Saúde › Exames", Regex("laborat|fleury|lavoisier|exame", RegexOption.IGNORE_CASE)),
        CatRule("saude", "dentista", "💊 Saúde › Dentista", Regex("odonto|dentist", RegexOption.IGNORE_CASE)),
        CatRule("saude", "consultas", "💊 Saúde › Consultas", Regex("cl[ií]nica|hospital|m[eé]dic|consult", RegexOption.IGNORE_CASE)),
        CatRule("educacao", "cursos", "📚 Educação › Cursos", Regex("udemy|alura|coursera|hotmart|curso", RegexOption.IGNORE_CASE)),
        CatRule("educacao", "livros", "📚 Educação › Livros", Regex("livraria|kindle|saraiva", RegexOption.IGNORE_CASE)),
        CatRule("lazer", "streaming", "🎬 Lazer › Streaming", Regex("netflix|spotify|disney|hbo|\\bmax\\b|prime ?video|youtube|deezer|globoplay|paramount|crunchyroll", RegexOption.IGNORE_CASE)),
        CatRule("lazer", "cinema-e-shows", "🎬 Lazer › Cinema e shows", Regex("cinema|cinemark|ingresso|sympla|eventim|teatro|\\bshow\\b", RegexOption.IGNORE_CASE)),
        CatRule("lazer", "bares", "🎬 Lazer › Bares", Regex("\\bbar\\b|choperia|cervej|\\bpub\\b|boteco|adega", RegexOption.IGNORE_CASE)),
        CatRule("lazer", "jogos", "🎬 Lazer › Jogos", Regex("steam|playstation|xbox|nintendo|epic games", RegexOption.IGNORE_CASE)),
        CatRule("lazer", "viagens", "🎬 Lazer › Viagens", Regex("hotel|airbnb|booking|pousada|decolar|hurb", RegexOption.IGNORE_CASE)),
        CatRule("familia", "pets", "👨‍👩‍👧 Família › Pets", Regex("pet ?shop|petz|cobasi|veterin", RegexOption.IGNORE_CASE)),
        CatRule("servicos", "celular", "🧾 Serviços › Celular", Regex("\\bvivo\\b|\\bclaro\\b|\\btim\\b|\\boi\\b", RegexOption.IGNORE_CASE)),
        CatRule("servicos", "assinaturas", "🧾 Serviços › Assinaturas", Regex("google ?play|app ?store|play ?store|icloud|google ?one|canva|picpay", RegexOption.IGNORE_CASE)),
        CatRule("servicos", "bancos-e-tarifas", "🧾 Serviços › Bancos e tarifas", Regex("tarifa|anuidade|\\biof\\b|juros", RegexOption.IGNORE_CASE)),
        CatRule("servicos", "cabeleireiro-estetica", "🧾 Serviços › Cabeleireiro/Estética", Regex("barbear|cabelei|sal[aã]o|est[eé]tica|manicure", RegexOption.IGNORE_CASE)),
        CatRule("moradia", "energia", "🏠 Moradia › Energia", Regex("enel|\\blight\\b|cemig|copel|celesc|coelba|energisa|neoenergia|equatorial", RegexOption.IGNORE_CASE)),
        CatRule("moradia", "agua", "🏠 Moradia › Água", Regex("sabesp|cedae|copasa|sanepar|embasa|saneam", RegexOption.IGNORE_CASE)),
        CatRule("moradia", "gas", "🏠 Moradia › Gás", Regex("comg[aá]s|ultragaz|liquig[aá]s|naturgy", RegexOption.IGNORE_CASE)),
        CatRule("moradia", "internet", "🏠 Moradia › Internet", Regex("internet|\\bnet\\b|fibra", RegexOption.IGNORE_CASE)),
        CatRule("moradia", "moveis-e-decoracao", "🏠 Moradia › Móveis e decoração", Regex("tok ?stok|etna|camicado|leroy|telha norte", RegexOption.IGNORE_CASE)),
        CatRule("vestuario", "roupas", "👕 Vestuário › Roupas", Regex("renner|riachuelo|c&a|zara|shein|hering|marisa|youcom", RegexOption.IGNORE_CASE)),
        CatRule("vestuario", "calcados", "👕 Vestuário › Calçados", Regex("centauro|netshoes|cal[cç]ado|arezzo|nike|adidas", RegexOption.IGNORE_CASE)),
        CatRule("trabalho", "software", "💼 Trabalho › Software", Regex("google ?workspace|microsoft|adobe|notion|github|openai|chatgpt", RegexOption.IGNORE_CASE)),
        CatRule("outros", "diversos", "✨ Outros › Diversos", Regex("amazon|mercado ?livre|magalu|magazine|shopee|aliexpress|americanas|casas bahia|kabum", RegexOption.IGNORE_CASE))
    )

    fun syncFromJs(ctx: Context, merchantsJson: String, catsJson: String) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_MERCHANTS, merchantsJson)
            .putString(KEY_CATS, catsJson)
            .apply()
    }

    private fun r2(v: Double): Double = (v * 100.0).roundToLong() / 100.0

    private fun parseMoney(raw: String): Double {
        val clean = if (raw.contains(',')) raw.replace(".", "").replace(',', '.') else raw
        return clean.toDoubleOrNull()?.let { r2(it) } ?: 0.0
    }

    private fun formatBrl(v: Double): String =
        String.format(Locale("pt", "BR"), "R\$ %,.2f", v)

    fun classify(
        ctx: Context,
        from: String,
        body: String,
        source: String,
        ts: Long = System.currentTimeMillis()
    ): Suggestion {
        var t = body.replace(Regex("\\s+"), " ").trim()
        val readableSender = from.trim().takeIf { it.isNotEmpty() && !it.matches(Regex("^\\+?\\d[\\d\\s-]*$")) } ?: ""
        if (readableSender.isNotEmpty() && t.lowercase().startsWith(readableSender.lowercase() + " - ")) {
            t = t.substring(readableSender.length + 3).trim()
        }

        // 1. Extrai valor
        var value = 0.0
        var amtEnd = -1
        for (m in AMOUNT_RE.findAll(t)) {
            val before = t.substring((m.range.first - 30).coerceAtLeast(0), m.range.first)
            if (Regex("limite|saldo|dispon", RegexOption.IGNORE_CASE).containsMatchIn(before)) continue
            value = parseMoney(m.groupValues[1])
            amtEnd = m.range.last + 1
            break
        }

        // 2. Detecta parcelamento (ex: "6x de R$ 100,00", "em 6x", "parcela 1/6")
        var instCur = 0
        var instTot = 0
        var instVal = 0.0
        var totVal = 0.0

        val mXDe = PARC_X_DE_RE.find(t)
        val mSlash = PARC_SLASH_RE.find(t)
        val mEmX = PARC_EM_X_RE.find(t)
        if (mXDe != null) {
            val tot = mXDe.groupValues[1].toIntOrNull() ?: 0
            val per = parseMoney(mXDe.groupValues[2])
            if (tot in 2..72 && per > 0) {
                instCur = 1; instTot = tot; instVal = per; totVal = r2(per * tot)
                if (value <= 0) value = per
            }
        } else if (mSlash != null && value > 0) {
            val cur = mSlash.groupValues[1].toIntOrNull() ?: 0
            val tot = mSlash.groupValues[2].toIntOrNull() ?: 0
            if (tot in 2..72 && cur in 1..tot) {
                instCur = cur; instTot = tot; instVal = value; totVal = r2(value * tot)
            }
        } else if (mEmX != null && value > 0) {
            val tot = mEmX.groupValues[1].toIntOrNull() ?: 0
            if (tot in 2..72) {
                instCur = 1; instTot = tot; totVal = value; instVal = r2(value / tot)
            }
        }

        val valueFormatted = when {
            instTot >= 2 -> "${formatBrl(totVal)} (${instTot}x de ${formatBrl(instVal)})"
            value > 0 -> formatBrl(value)
            else -> "Valor não identificado"
        }

        // 3. Extrai estabelecimento / descricao
        val isPix = Regex("\\bpix\\b|transfer[eê]ncia", RegexOption.IGNORE_CASE).containsMatchIn(t)
        val isSaque = Regex("\\bsaque\\b", RegexOption.IGNORE_CASE).containsMatchIn(t)
        val after = if (amtEnd in 0..t.length) t.substring(amtEnd) else ""

        val tries = listOf(
            Pair(t, Regex("local:?\\s*([^,.;]+)", RegexOption.IGNORE_CASE)),
            Pair(after, Regex("^\\s*(?:em|no|na|-|–|:)\\s+([^\\d\\s][\\s\\S]*?)$STOP_LOOKAHEAD", RegexOption.IGNORE_CASE)),
            Pair(after, Regex("^\\s+([A-Z][A-Z0-9*&'.\\- ]{2,}?)$STOP_LOOKAHEAD")),
            Pair(t, Regex("final \\d{4}\\s*[-–:]\\s*(.+?)\\s+(?:valor\\s+)?(?:R\\$|BRL)", RegexOption.IGNORE_CASE)),
            Pair(t, Regex("^([A-ZÀ-Ú0-9][^–\\-:|]{1,40}?)\\s*[-–:]\\s*(?:R\\$|BRL)\\s*\\d", RegexOption.IGNORE_CASE)),
            Pair(t, Regex("estabelecimento:?\\s*([\\s\\S]+?)$STOP_LOOKAHEAD", RegexOption.IGNORE_CASE)),
            Pair(t, Regex("\\b(?:em|no|na)\\s+([A-Z0-9][A-Z0-9*&'.\\- ]{2,}?)$STOP_LOOKAHEAD")),
            Pair(t, Regex("pedido\\s+(?:confirmad[oa]|realizad[oa]|feito)\\s+(?:em|no|na)\\s+([\\s\\S]+?)$STOP_LOOKAHEAD", RegexOption.IGNORE_CASE))
        )

        var rawDesc: String? = null
        for ((src, re) in tries) {
            val m = re.find(src)
            val cand = m?.groupValues?.getOrNull(1)?.trim() ?: continue
            if (Regex("[a-zA-ZÀ-ÿ]{2}").containsMatchIn(cand) && !BAD_DESC.containsMatchIn(cand)) {
                rawDesc = cand
                break
            }
        }
        if (rawDesc == null && (isPix || Regex("\\bpag(?:ou|o|amento)\\b", RegexOption.IGNORE_CASE).containsMatchIn(t))) {
            val m = Regex("\\b(?:para|pra)\\s+([\\s\\S]+?)$STOP_LOOKAHEAD", RegexOption.IGNORE_CASE).find(t)
            val cand = m?.groupValues?.getOrNull(1)?.trim()
            if (!cand.isNullOrEmpty() && !BAD_DESC.containsMatchIn(cand)) rawDesc = cand
        }

        val bank = guessBank("$readableSender $t")
        var desc = rawDesc?.let { cleanName(it) } ?: ""
        // nome de banco como remetente nao identifica estabelecimento (ver parseSms no app.js)
        val hadMerchant = desc.isNotEmpty() || (readableSender.isNotEmpty() && guessBank(readableSender).isEmpty())
        if (desc.isEmpty() && readableSender.isNotEmpty()) desc = cleanName(readableSender)
        if (desc.isEmpty()) {
            desc = when {
                isSaque -> "Saque"
                isPix -> "Pix enviado"
                bank.isNotEmpty() -> "Compra $bank"
                else -> "Compra"
            }
        } else if (isPix && !desc.startsWith("Pix", ignoreCase = true) && !desc.equals(readableSender, ignoreCase = true)) {
            desc = "Pix $desc"
        }

        // 4. Data da despesa (YYYY-MM-DD)
        val isoDate = resolveDate(t, ts)

        // 5. Categoria e aprendizado sincronizado
        val mKey = if (hadMerchant) merchantKey(desc) else ""
        val resolved = resolveCategory(ctx, mKey, desc, readableSender)
        val finalDesc = resolved.first
        val catSel = resolved.second

        val originApp = when {
            readableSender.isNotEmpty() -> readableSender
            bank.isNotEmpty() -> bank
            else -> "Celular"
        }
        val channelLabel = if (source == "push") "Push" else "SMS"
        val originLabel = "$originApp ($channelLabel)"

        return Suggestion(
            value = if (instTot >= 2) instVal else value,
            valueFormatted = valueFormatted,
            desc = finalDesc,
            date = isoDate,
            catId = catSel.catId,
            subId = catSel.subId,
            categoryLabel = catSel.label,
            bank = bank,
            mkey = mKey,
            originLabel = originLabel,
            installmentCurrent = instCur,
            installmentTotal = instTot,
            installmentValue = instVal,
            totalValue = totVal
        )
    }

    private fun resolveDate(text: String, ts: Long): String {
        val base = Calendar.getInstance().apply { timeInMillis = if (ts > 0) ts else System.currentTimeMillis() }
        val dm = Regex("(?:^|[^\\d,/])(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?(?![\\d,/])").find(text)
        if (dm != null) {
            // Ignora se for padrao "parcela 1/6"
            val before = text.substring((dm.range.first - 10).coerceAtLeast(0), dm.range.first + 1)
            if (!Regex("parc", RegexOption.IGNORE_CASE).containsMatchIn(before)) {
                val d = dm.groupValues[1].toIntOrNull() ?: 0
                val mo = dm.groupValues[2].toIntOrNull() ?: 0
                var y = dm.groupValues[3].takeIf { it.isNotEmpty() }?.toIntOrNull()?.let { if (it < 100) 2000 + it else it }
                    ?: base.get(Calendar.YEAR)
                if (d in 1..31 && mo in 1..12) {
                    if (dm.groupValues[3].isEmpty()) {
                        val cand = Calendar.getInstance().apply { set(y, mo - 1, d, 0, 0, 0) }
                        if (cand.timeInMillis - base.timeInMillis > 2 * 86_400_000L) y--
                    }
                    return String.format(Locale.US, "%04d-%02d-%02d", y, mo, d)
                }
            }
        }
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            base.get(Calendar.YEAR),
            base.get(Calendar.MONTH) + 1,
            base.get(Calendar.DAY_OF_MONTH)
        )
    }

    private fun resolveCategory(ctx: Context, mKey: String, desc: String, sender: String): Pair<String, CatSelection> {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val merchantsStr = sp.getString(KEY_MERCHANTS, null)
        val catsStr = sp.getString(KEY_CATS, null)
        val catsMap = mutableMapOf<String, Triple<String, String, Map<String, String>>>()

        if (!catsStr.isNullOrBlank()) {
            try {
                val arr = JSONArray(catsStr)
                for (i in 0 until arr.length()) {
                    val c = arr.getJSONObject(i)
                    val id = c.optString("id")
                    val name = c.optString("name")
                    val icon = c.optString("icon", "✨")
                    val subsObj = c.optJSONArray("subs")
                    val subs = mutableMapOf<String, String>()
                    if (subsObj != null) {
                        for (j in 0 until subsObj.length()) {
                            val s = subsObj.getJSONObject(j)
                            subs[s.optString("id")] = s.optString("name")
                        }
                    }
                    catsMap[id] = Triple(icon, name, subs)
                }
            } catch (_: Exception) {}
        }

        fun formatCat(catId: String, subId: String): CatSelection? {
            val c = catsMap[catId] ?: return null
            val validSub = if (c.third.containsKey(subId)) subId else ""
            val subName = c.third[validSub]
            val lbl = if (!subName.isNullOrBlank()) "${c.first} ${c.second} › $subName" else "${c.first} ${c.second}"
            return CatSelection(catId, validSub, lbl)
        }

        if (mKey.isNotEmpty() && !merchantsStr.isNullOrBlank()) {
            try {
                val mObj = JSONObject(merchantsStr).optJSONObject(mKey)
                if (mObj != null) {
                    val alias = mObj.optString("alias").takeIf { it.isNotBlank() } ?: desc
                    val catId = mObj.optString("catId")
                    val subId = mObj.optString("subId")
                    val sel = formatCat(catId, subId) ?: defaultRuleSelection(alias, sender)
                    return Pair(alias, sel)
                }
            } catch (_: Exception) {}
        }

        val def = defaultRuleSelection(desc, sender)
        val syncedSel = formatCat(def.catId, def.subId) ?: def
        return Pair(desc, syncedSel)
    }

    private fun findMatchingRule(text: String): CatRule? =
        RULES.firstOrNull { it.re.containsMatchIn(text) }

    private fun defaultRuleSelection(desc: String, sender: String): CatSelection {
        val r1 = findMatchingRule(desc)
        if (r1 != null && r1.catId != "outros") {
            return CatSelection(r1.catId, "${r1.catId}.${r1.subSlug}", r1.defaultLabel)
        }
        if (sender.isNotEmpty()) {
            val r2 = findMatchingRule(sender)
            if (r2 != null) return CatSelection(r2.catId, "${r2.catId}.${r2.subSlug}", r2.defaultLabel)
        }
        if (r1 != null) return CatSelection(r1.catId, "${r1.catId}.${r1.subSlug}", r1.defaultLabel)
        return CatSelection("outros", "outros.diversos", "✨ Outros › Diversos")
    }

    fun smsHash(s: String): String {
        var x = 0
        var i = 0
        while (i < s.length) {
            val cp = Character.codePointAt(s, i)
            // Espelha exatamente String iterator + charCodeAt(0) do JS
            val chCode = s[i].code
            x = x * 31 + chCode
            i += Character.charCount(cp)
        }
        return x.toUInt().toString(36)
    }

    private fun merchantKey(d: String): String {
        val norm = Normalizer.normalize(d.lowercase(), Normalizer.Form.NFD)
            .replace(Regex("[\\p{InCombiningDiacriticalMarks}]"), "")
            .replace(Regex("[^a-z ]"), " ")
        return norm.split(Regex("\\s+"))
            .filter { it.length > 1 && !STOP_WORDS.contains(it) }
            .take(3)
            .joinToString(" ")
    }

    private fun cleanName(s: String): String {
        val cleaned = s.replace(Regex(" (?:para o |no seu |no |do )?cart[aã]o.*$", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\s+"), " ")
            .replace(Regex("^[\\s\\-–:]+|[\\s\\-–:.,;]+$"), "")
            .take(40)
            .trim()
        return cleaned.lowercase().replace(Regex("(^|[\\s\\-*/.])([a-zà-ú])")) {
            it.groupValues[1] + it.groupValues[2].uppercase()
        }
    }

    private fun guessBank(s: String): String = when {
        Regex("nubank|nu pagamentos|\\bnu\\b", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Nubank"
        Regex("ita[uú]", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Itaú"
        Regex("banco inter|\\binter\\b", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Inter"
        Regex("bradesco", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Bradesco"
        Regex("santander", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Santander"
        Regex("banco do brasil|\\bbb\\b", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Banco do Brasil"
        Regex("caixa econ|caixa tem|\\bcaixa\\b", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Caixa"
        Regex("c6 ?bank|\\bc6\\b", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "C6 Bank"
        Regex("picpay", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "PicPay"
        Regex("mercado pago", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Mercado Pago"
        Regex("pagbank|pagseguro", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "PagBank"
        Regex("google wallet|carteira do google|google pay", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Google Wallet"
        Regex("samsung wallet|samsung pay", RegexOption.IGNORE_CASE).containsMatchIn(s) -> "Samsung Wallet"
        else -> ""
    }
}
