
package com.example.mobiles

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.microsoft.identity.client.AcquireTokenParameters
import com.microsoft.identity.client.AuthenticationCallback
import com.microsoft.identity.client.IAuthenticationResult
import com.microsoft.identity.client.IPublicClientApplication
import com.microsoft.identity.client.ISingleAccountPublicClientApplication
import com.microsoft.identity.client.PublicClientApplication
import com.microsoft.identity.client.exception.MsalException
import org.json.JSONObject

class Login : AppCompatActivity() {

    private lateinit var loginButton: MaterialButton

    private var msalApp: ISingleAccountPublicClientApplication? = null

    private val apiScopes = arrayOf(
        "api://37a98e70-c228-44fe-ae7e-5d7da1886b4a/access_as_user"
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContentView(R.layout.activity_login)

        loginButton = findViewById(R.id.loginButton)

        val signup = findViewById<TextView>(R.id.signup)
        val forgotPassword = findViewById<TextView>(R.id.forgotPassword)

        loginButton.isEnabled = false

        loginButton.setOnClickListener {
            startMicrosoftSignIn()
        }

        signup.setOnClickListener {
            startMicrosoftSignIn()
        }

        forgotPassword.setOnClickListener {
            startMicrosoftSignIn()
        }

        initialiseMsal()
    }

    private fun initialiseMsal() {

        PublicClientApplication.createSingleAccountPublicClientApplication(
            applicationContext,
            R.raw.auth_config_ciam_auth,

            object : IPublicClientApplication
            .ISingleAccountApplicationCreatedListener {

                override fun onCreated(
                    application: ISingleAccountPublicClientApplication
                ) {
                    msalApp = application

                    runOnUiThread {
                        loginButton.isEnabled = true
                    }
                }

                override fun onError(exception: MsalException) {

                    val details =
                        "${exception.errorCode}: ${exception.message}"

                    Log.e(
                        "Login",
                        "MSAL initialisation failed: $details",
                        exception
                    )

                    runOnUiThread {
                        loginButton.isEnabled = false

                        Toast.makeText(
                            this@Login,
                            "Microsoft setup failed: $details",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
        )
    }

    private fun startMicrosoftSignIn() {

        val application = msalApp

        if (application == null) {
            Toast.makeText(
                this,
                "Microsoft is still loading. Please try again.",
                Toast.LENGTH_SHORT
            ).show()

            return
        }

        loginButton.isEnabled = false

        val parameters = AcquireTokenParameters.Builder()
            .startAuthorizationFromActivity(this)
            .withScopes(apiScopes.toMutableList())
            .withCallback(object : AuthenticationCallback {

                override fun onSuccess(
                    result: IAuthenticationResult
                ) {

                    val accessToken = result.accessToken

                    ResidentSession.accessToken = accessToken

                    callResidentApi(accessToken)
                }

                override fun onError(exception: MsalException) {

                    val details =
                        "${exception.errorCode}: ${exception.message}"

                    Log.e(
                        "Login",
                        "Microsoft token acquisition failed: $details",
                        exception
                    )

                    runOnUiThread {
                        loginButton.isEnabled = true

                        Toast.makeText(
                            this@Login,
                            "Microsoft sign-in failed: $details",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }

                override fun onCancel() {

                    runOnUiThread {
                        loginButton.isEnabled = true

                        Toast.makeText(
                            this@Login,
                            "Sign-in cancelled.",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
            })
            .build()

        try {
            application.acquireToken(parameters)

        } catch (exception: MsalException) {

            val details =
                "${exception.errorCode}: ${exception.message}"

            Log.e(
                "Login",
                "Error acquiring access token: $details",
                exception
            )

            loginButton.isEnabled = true

            Toast.makeText(
                this,
                "Could not acquire access token: $details",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun callResidentApi(accessToken: String) {

        Thread {

            val result = ResidentApi.get(
                path = "/api/me",
                token = accessToken
            )

            runOnUiThread {

                if (isFinishing || isDestroyed) {
                    return@runOnUiThread
                }

                if (result.statusCode in 200..299) {

                    Toast.makeText(
                        this@Login,
                        "Login successful",
                        Toast.LENGTH_SHORT
                    ).show()

                    startActivity(
                        Intent(
                            this@Login,
                            MainActivity::class.java
                        )
                    )

                    finish()

                } else {

                    ResidentSession.accessToken = null
                    loginButton.isEnabled = true

                    val details = try {
                        JSONObject(result.body)
                            .optString("detail")
                            .ifBlank { result.body }
                    } catch (exception: Exception) {
                        result.body
                    }

                    val message =
                        if (result.statusCode == -1) {
                            "Connection failed: $details"
                        } else {
                            "API error (${result.statusCode}): $details"
                        }

                    Log.e(
                        "Login",
                        "Resident API request failed: $message"
                    )

                    Toast.makeText(
                        this@Login,
                        message.take(350),
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }.start()
    }
}

