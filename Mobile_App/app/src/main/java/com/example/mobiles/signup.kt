
package com.example.mobiles

import android.os.Bundle
import android.util.Patterns
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText

class Signup : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_signup)

        val emailInput = findViewById<TextInputEditText>(R.id.emailSign)
        val passwordInput = findViewById<TextInputEditText>(R.id.passwordSign)
        val confirmPasswordInput =
            findViewById<TextInputEditText>(R.id.confirmPassword)

        val signupButton = findViewById<MaterialButton>(R.id.signupBtn)
        val loginLink = findViewById<TextView>(R.id.logBtn)
        val backButton = findViewById<ImageView>(R.id.backButton)

        loginLink.setOnClickListener {
            finish()
        }

        backButton.setOnClickListener {
            finish()
        }

        signupButton.setOnClickListener {
            val email = emailInput.text?.toString()?.trim().orEmpty()
            val password = passwordInput.text?.toString().orEmpty()
            val confirmPassword =
                confirmPasswordInput.text?.toString().orEmpty()

            emailInput.error = null
            passwordInput.error = null
            confirmPasswordInput.error = null

            var isValid = true

            if (email.isBlank()) {
                emailInput.error = "Email is required"
                isValid = false
            } else if (!Patterns.EMAIL_ADDRESS.matcher(email).matches()) {
                emailInput.error = "Enter a valid email address"
                isValid = false
            }

            if (password.isBlank()) {
                passwordInput.error = "Password is required"
                isValid = false
            } else if (password.length < 8) {
                passwordInput.error =
                    "Password must be at least 8 characters"
                isValid = false
            }

            if (confirmPassword.isBlank()) {
                confirmPasswordInput.error =
                    "Please confirm your password"
                isValid = false
            } else if (password != confirmPassword) {
                confirmPasswordInput.error =
                    "Passwords do not match"
                isValid = false
            }

            if (isValid) {
                Toast.makeText(
                    this,
                    "Your details are valid. Account registration is not connected yet.",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
    }
}
