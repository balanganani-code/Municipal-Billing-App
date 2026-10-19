
package com.example.mobiles

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Patterns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment

class AccountDetailsFragment : Fragment() {

    private lateinit var fullNameInput: EditText
    private lateinit var emailInput: EditText
    private lateinit var phoneInput: EditText
    private lateinit var profileImage: ImageView

    private var selectedImageUri: Uri? = null

    companion object {
        private const val PREFS_NAME = "MyPrefs"
        private const val KEY_FULL_NAME = "fullName"
        private const val KEY_EMAIL = "email"
        private const val KEY_PHONE_NUMBER = "phoneNumber"
        private const val KEY_IMAGE_URI = "imageUri"
    }

    private val imagePicker =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->

            if (uri != null) {

                try {
                    requireContext().contentResolver
                        .takePersistableUriPermission(
                            uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                        )
                } catch (_: SecurityException) {
                    // Continue using the temporary permission if needed.
                }

                selectedImageUri = uri

                if (::profileImage.isInitialized) {
                    profileImage.setImageURI(uri)
                }
            }
        }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(
            R.layout.fragment_account_details,
            container,
            false
        )
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        // Connect the XML fields
        fullNameInput = view.findViewById(R.id.fullNameInput)
        emailInput = view.findViewById(R.id.emailInput)
        phoneInput = view.findViewById(R.id.phoneInput)
        profileImage = view.findViewById(R.id.profileImage)

        val backBtn = view.findViewById<TextView>(R.id.backBtn)

        val changePhotoButton =
            view.findViewById<Button>(R.id.btnChangePhoto)

        val saveProfileButton =
            view.findViewById<Button>(R.id.saveProfile)

        backBtn.setOnClickListener {
            returnToProfile()
        }

        changePhotoButton.setOnClickListener {
            chooseProfileImage()
        }

        profileImage.setOnClickListener {
            chooseProfileImage()
        }

        saveProfileButton.setOnClickListener {
            saveProfile()
        }

        loadSavedDetails()
    }

    private fun chooseProfileImage() {
        imagePicker.launch(
            arrayOf("image/*")
        )
    }

    private fun loadSavedDetails() {

        val prefs = requireContext().getSharedPreferences(
            PREFS_NAME,
            Context.MODE_PRIVATE
        )

        fullNameInput.setText(
            prefs.getString(KEY_FULL_NAME, "") ?: ""
        )

        emailInput.setText(
            prefs.getString(KEY_EMAIL, "") ?: ""
        )

        phoneInput.setText(
            prefs.getString(KEY_PHONE_NUMBER, "") ?: ""
        )

        val savedImageUri = prefs.getString(KEY_IMAGE_URI, null)

        if (!savedImageUri.isNullOrBlank()) {

            val uri = Uri.parse(savedImageUri)

            try {
                profileImage.setImageURI(uri)
                selectedImageUri = uri

            } catch (_: SecurityException) {
                selectedImageUri = null
            }
        }
    }

    private fun saveProfile() {

        val name = fullNameInput.text.toString().trim()
        val email = emailInput.text.toString().trim()
        val phoneNumber = phoneInput.text.toString().trim()

        if (name.isBlank()) {
            fullNameInput.error = "Name is required"
            fullNameInput.requestFocus()
            return
        }

        if (!Patterns.EMAIL_ADDRESS.matcher(email).matches()) {
            emailInput.error = "Enter a valid email address"
            emailInput.requestFocus()
            return
        }

        val phoneDigits = phoneNumber.filter { it.isDigit() }

        if (phoneDigits.length != 10) {
            phoneInput.error = "Enter a valid 10-digit phone number"
            phoneInput.requestFocus()
            return
        }

        val prefs = requireContext().getSharedPreferences(
            PREFS_NAME,
            Context.MODE_PRIVATE
        )

        val editor = prefs.edit()

        editor.putString(KEY_FULL_NAME, name)
        editor.putString(KEY_EMAIL, email)
        editor.putString(KEY_PHONE_NUMBER, phoneNumber)

        selectedImageUri?.let { uri ->
            editor.putString(KEY_IMAGE_URI, uri.toString())
        }

        editor.apply()

        Toast.makeText(
            requireContext(),
            "Profile details saved successfully",
            Toast.LENGTH_SHORT
        ).show()
    }

    private fun returnToProfile() {

        val fragmentManager = parentFragmentManager

        if (fragmentManager.backStackEntryCount > 0) {

            fragmentManager.popBackStack()

        } else {

            fragmentManager.beginTransaction()
                .replace(R.id.container, ProfileFragment())
                .commit()
        }
    }
}
