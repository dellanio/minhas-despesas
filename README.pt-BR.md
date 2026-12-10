<div align="center">

<img src="play-store/icon-512.png" alt="Ícone do Minhas Despesas" width="128" />

# Minhas Despesas

**Controle de gastos pessoais para Android: painel mensal, categorias, contas fixas e parcelas, captura automática de compras por SMS e notificações, com sincronização opcional via Firebase**

[![Plataforma](https://img.shields.io/badge/Plataforma-Android%2010%2B-3DDC84.svg?style=flat&logo=android)](https://developer.android.com)
[![Release](https://img.shields.io/github/v/release/dellanio/minhas-despesas?label=Download&color=2ea44f)](https://github.com/dellanio/minhas-despesas/releases/latest)
[![Linguagem](https://img.shields.io/badge/Linguagem-Kotlin%20%2B%20WebView%20(HTML%2FJS)-7F52FF.svg?style=flat&logo=kotlin)](https://kotlinlang.org)
[![Backend](https://img.shields.io/badge/Sync-Firebase%20Firestore%20(opcional)-FFCA28.svg?style=flat&logo=firebase)](https://firebase.google.com)
[![Offline](https://img.shields.io/badge/Funciona-Offline-success.svg?style=flat)](#-principais-recursos)

*Seus dados ficam no celular. A nuvem é opcional.*

[English (README.md)](README.md)

</div>

---

## ⬇️ Download

- **APK Android (`v1.2.0`, flavor `direct` — SMS + Notificações):** baixe [`MinhasDespesas-v1.2.0-direct.apk`](https://github.com/dellanio/minhas-despesas/releases/download/v1.2.0/MinhasDespesas-v1.2.0-direct.apk) ou acesse a página de [Releases do GitHub](https://github.com/dellanio/minhas-despesas/releases/latest).
  - Funciona 100% offline sem configuração prévia (nenhuma chave Firebase vem embutida). Para sincronizar na nuvem, o assistente em **Mais → Nuvem (Firebase)** ajuda a criar e conectar o seu próprio projeto.
  - Para instalar no Android 10+, abra o `.apk` baixado e autorize **Instalar apps desconhecidos** se solicitado.
- **Google Play (flavor `play` — Teste fechado / Alpha):** participe pelo link de [Testes do Google Play](https://play.google.com/apps/testing/com.planoplusdev.minhasdespesas) (apenas notificações push; permissões de SMS removidas conforme política da loja).

## 📸 Telas

<div align="center">
  <table>
    <tr>
      <td align="center"><b>Visão geral</b></td>
      <td align="center"><b>Extrato</b></td>
      <td align="center"><b>Fixas</b></td>
    </tr>
    <tr>
      <td><img src="play-store/screenshots/01-home.png" alt="Visão geral" width="220" /></td>
      <td><img src="play-store/screenshots/02-extrato.png" alt="Extrato" width="220" /></td>
      <td><img src="play-store/screenshots/03-fixas.png" alt="Fixas" width="220" /></td>
    </tr>
  </table>
</div>

As telas usam dados de demonstração.

## ⚡ O problema

Planilha dá trabalho, e o app do banco só mostra as contas dele. Compras pequenas ficam sem registro, parcelas e contas fixas se perdem, e no fim do mês ninguém sabe para onde o dinheiro foi.

## 💡 A solução: Minhas Despesas

Um app Android que registra os gastos com o mínimo de digitação. Ele lê os avisos de compra que chegam no celular, sugere loja e categoria e mostra o mês num painel só, com o acumulado do dia a dia.

## 🚀 Principais recursos

- **Visão do mês:** seletor de mês, receitas, despesas e saldo, progresso do orçamento e gráfico diário acumulado (linha cheia até hoje, tracejada para contas futuras conhecidas).
- **Categorias e subcategorias:** editáveis, com ícone, cor e orçamento.
- **Fixas e parcelas:** itens mensais, parcelamentos, marcação de pago/recebido e ajuste de valor por mês.
- **Captura de compras (opcional):** por SMS (build `direct`) e por notificações (todas as builds), com filtro de apps para ignorar mensageiros.
- **Layouts de SMS editáveis:** modelos com os marcadores `{valor}`, `{loja}`, `{data}`, `{hora}`, `{cartao}`, `{parcelas}`, `{*}` ou regex com grupos nomeados; mensagens não reconhecidas vão para uma fila de revisão.
- **Aprende estabelecimentos:** ao corrigir nome ou categoria, aplica a correção em lançamentos passados e futuros da mesma loja.
- **Firebase opcional:** login por e-mail, Firestore, offline primeiro, alterações locais mantidas em caso de conflito.
- **Exportação:** backup JSON e CSV.

## 🏗️ Arquitetura

- **Casca nativa (Kotlin):** `MainActivity` hospeda uma WebView; receivers e serviços tratam SMS (`SmsReceiver`), notificações (`PushNotificationListener`) e sincronização em segundo plano (`FirestoreBgSync`).
- **Interface e lógica (`app/src/main/assets/index.html` + `app.js`):** uma página com todas as telas e o armazenamento local, sob uma Content-Security-Policy rígida (sem scripts inline ou remotos).
- **SDK do Firebase:** o pacote oficial `firebase` do npm, com versão fixa em `package.json`/`package-lock.json` e empacotado no APK na compilação (`web/firebase-sdk.js` → `app/src/main/assets/firebase-sdk.js`). Nada é baixado quando o app roda.
- **Nuvem (opcional):** Firestore em `/users/{uid}/...`; o `firestore.rules` limita cada conta ao próprio caminho.
- **Dois flavors:**
  - `direct`: APK instalado direto, application id `com.minhasdespesas.app`, SMS ativo.
  - `play`: build da Google Play, application id `com.planoplusdev.minhasdespesas`, permissões de SMS removidas.

## 🔧 Configuração

### 1. Firebase (só se quiser sincronizar)

Nenhum projeto Firebase vem embutido no app: cada pessoa conecta o seu. Em **Mais → Nuvem**, um assistente guia os 4 passos:

1. Criar um projeto no [console do Firebase](https://console.firebase.google.com) (o plano gratuito Spark basta).
2. Ativar **Authentication → E-mail/senha**.
3. Criar o banco **Firestore** e publicar as regras. O botão **Copiar as regras** copia o `firestore.rules` deste repositório, que vai dentro do app.
4. Registrar um **app Web** e colar o `firebaseConfig` no app.

A configuração fica só no aparelho. O build nunca empacota um `firebase-config.js`, mesmo que exista na pasta de assets, e o `ci/verificar-apk.sh` reprova o APK que levar um.

O `firebaseConfig` web é um identificador público; a segurança vem das regras do Firestore e do login. Nunca versione uma chave de conta de serviço.

### 2. Build

Exige Node.js 20+, JDK 17+ (testado com JDK 21), Android SDK 36 e Gradle 8.11.1.

```bash
npm ci --ignore-scripts   # instala o SDK do Firebase e o esbuild nas versões fixas
npm run build:web         # empacota o SDK em app/src/main/assets/firebase-sdk.js
gradle :app:assembleDirectDebug
```

O build do Gradle para com uma mensagem se faltar o pacote do SDK. O Dependabot abre pull requests quando saem atualizações do Firebase, das GitHub Actions ou das dependências do Gradle.

A assinatura vem de `local.properties` ou de variáveis de ambiente, nunca do repositório:

| Uso | `local.properties` | Ambiente |
| --- | --- | --- |
| Chave pessoal (`direct`) | `pessoal.storeFile`, `pessoal.storePassword`, `pessoal.keyAlias`, `pessoal.keyPassword` | `PESSOAL_STORE_FILE`, `PESSOAL_STORE_PASSWORD`, `PESSOAL_KEY_ALIAS`, `PESSOAL_KEY_PASSWORD` |
| Chave de upload da Play | `play.storeFile`, `play.storePassword`, `play.keyAlias`, `play.keyPassword` | `PLAY_STORE_FILE`, `PLAY_STORE_PASSWORD`, `PLAY_KEY_ALIAS`, `PLAY_KEY_PASSWORD` |

Sem chave, as builds release saem sem assinatura.

### 3. Ativar o SMS (build `direct`)

Abra o app, toque em **Ative a leitura de SMS** e conceda as permissões de SMS e notificações. Confira o primeiro lançamento de cada formato de mensagem do banco: os modelos de Nubank e Itaú que vêm no app são exemplos e precisam ser confirmados com mensagens reais.

## 🔒 Privacidade

- Sem anúncios e sem venda de dados.
- O texto de SMS e de notificações é processado no aparelho.
- Com o Firebase ativo, lançamentos, layouts e a fila de revisão (que inclui o texto do SMS) sincronizam para a sua própria conta.
- A política de privacidade está em `play-store/public/privacidade.html`.

## ⚠️ Limitações

- O APK `direct` nos Releases do GitHub é assinado com chave de debug quando não há secrets de assinatura configurados no GitHub Actions; o flavor `play` é distribuído separadamente pelo Teste fechado do Google Play.
- O repositório não tem testes automatizados.
- `.github/workflows/gerar-apk.yml` roda automaticamente em push/PR na `main` (gerando o artefato APK `direct`) e publica um GitHub Release em tags `v*` ou execução manual (`publish_release=true`), compilando release assinado quando `PESSOAL_KEYSTORE_BASE64` e variáveis relacionadas estiverem configuradas; caso contrário, `directDebug`.
- Ainda não há licença definida.
