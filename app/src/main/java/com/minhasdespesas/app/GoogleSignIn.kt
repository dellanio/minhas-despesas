package com.minhasdespesas.app

import android.app.Activity
import android.os.CancellationSignal
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * Login com Google pelo seletor de contas do Android. Devolve o ID token, que o JS troca por uma sessao
 * do Firebase. O token nunca e guardado aqui: so vai para o JS, que o entrega ao SDK do Firebase.
 */
object GoogleSignIn {
    fun start(activity: Activity, webClientId: String, done: (idToken: String?, error: String?) -> Unit) {
        val option = GetSignInWithGoogleOption.Builder(webClientId).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        CredentialManager.create(activity).getCredentialAsync(
            activity, request, CancellationSignal(), activity.mainExecutor,
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    val c = result.credential
                    if (c is CustomCredential && c.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                        try { done(GoogleIdTokenCredential.createFrom(c.data).idToken, null) }
                        catch (e: Exception) { done(null, "Resposta do Google inválida.") }
                    } else done(null, "Tipo de credencial inesperado.")
                }
                override fun onError(e: GetCredentialException) = done(null, message(e))
            })
    }

    fun message(e: GetCredentialException): String = when (e) {
        is GetCredentialCancellationException -> "cancelado"
        is NoCredentialException -> "Nenhuma conta Google encontrada neste aparelho."
        else -> "Não foi possível entrar com o Google. Confira se o login com Google está ativo no Firebase e se o SHA-1 do app foi cadastrado (${e.type})."
    }
}
