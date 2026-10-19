package com.example.mobiles

import android.content.Intent
import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import android.widget.EditText
import android.widget.Button
import android.util.Patterns
import android.widget.LinearLayout
import android.widget.Toast
import com.google.android.material.textfield.TextInputLayout
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
import android.widget.TextView
import android.widget.ImageView


class Signup : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContentView(R.layout.activity_signup)

        val emailInput = findViewById<TextInputEditText>(R.id.emailSign)
        val passwordInput = findViewById< TextInputEditText>(R.id.passwordSign)

        val confirmPasswordInput = findViewById<TextInputEditText>(R.id.confirmPassword)

        val signupButton = findViewById<MaterialButton>(R.id.signupBtn)

        val loginLink=findViewById<TextView>(R.id.logBtn)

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
            val confirmPassword = confirmPasswordInput.text?.toString().orEmpty()


           emailInput.error = null
            passwordInput.error = null
            confirmPasswordInput.error = null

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

                confirmPassword.isBlank() -> {
                    confirmPasswordInput.error = "Confirm password is required"
                }

                password != confirmPassword -> {
                    confirmPasswordInput.error = "Passwords do not match"
                }

                else -> {
                    Toast.makeText(this, "Account created successfully", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }
}


