package com.example.mobiles

import android.content.Intent
import android.os.Bundle
import android.util.Patterns
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText





class Login : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)


        setContentView(R.layout.activity_login)

        val emailInput = findViewById<TextInputEditText>(R.id.emailInput)
        val passwordInput = findViewById<TextInputEditText>(R.id.passwordInput)
        val loginButton = findViewById<MaterialButton>(R.id.loginButton)
        val signup =findViewById<TextView>(R.id.signup)
        val forgotPassword = findViewById<TextView>(R.id.forgotPassword)



        signup.setOnClickListener {
            val intent = Intent(this, Signup::class.java)
            startActivity(intent)
        }

        forgotPassword.setOnClickListener {
            val email = emailInput.text.toString().trim().orEmpty()

            when {
                email.isBlank() -> {
                    emailInput.error = "Email is required"
                }

                else -> {
                    requestPasswordReset(email)
                }
            }
        }

        loginButton.setOnClickListener {
            val email = emailInput.text.toString().trim()
            val password = passwordInput.text.toString().trim()

            emailInput.error=null
            passwordInput.error=null



            when {
                email.isBlank() -> {
                    emailInput.error = "Email is required"
                }

                !Patterns.EMAIL_ADDRESS.matcher(email).matches() -> {
                    emailInput.error = "Enter valid email."
                }

                password.isBlank() -> {
                    passwordInput.error = "Password is required"
                }

                password.length < 8 -> {
                    passwordInput.error = "Password must be at least 8 characters long"
                }

                else -> {
                    Toast.makeText(this, "Login successful", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }
}

private fun requestPasswordReset(email: String){

}



