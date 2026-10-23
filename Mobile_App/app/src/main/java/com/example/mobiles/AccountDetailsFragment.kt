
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
import org.json.JSONObject

class AccountDetailsFragment : Fragment() {

    private lateinit var fullNameInput: EditText
    private lateinit var emailInput: EditText
    private lateinit var phoneInput: EditText
    private lateinit var profileImage: ImageView
    private lateinit var saveProfileButton: Button

    private var selectedImageUri: Uri? = null

    companion object {
        private const val PREFS_NAME = "MyPrefs"
        private const val KEY_IMAGE_URI = "imageUri"
    }

    private val imagePicker =
        registerForActivityResult(
            ActivityResultContracts.OpenDocument()
        ) { uri: Uri? ->

            if (uri != null) {

                try {
                    requireContext()
                        .contentResolver
                        .takePersistableUriPermission(
                            uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                        )
                } catch (_: SecurityException) {
                }

                selectedImageUri = uri

                try {
                    profileImage.setImageURI(uri)
                } catch (exception: Exception) {
                    Toast.makeText(
                        requireContext(),
                        "Could not display the selected image.",
                        Toast.LENGTH_SHORT
                    ).show()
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

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?
    ) {
        super.onViewCreated(view, savedInstanceState)

        fullNameInput =
            view.findViewById(R.id.fullNameInput)

        emailInput =
            view.findViewById(R.id.emailInput)

        phoneInput =
            view.findViewById(R.id.phoneInput)

        profileImage =
            view.findViewById(R.id.profileImage)

        val backBtn =
            view.findViewById<TextView>(R.id.backBtn)

        val changePhotoButton =
            view.findViewById<Button>(R.id.btnChangePhoto)

        saveProfileButton =
            view.findViewById(R.id.saveProfile)

        fullNameInput.isFocusable = false
        fullNameInput.isFocusableInTouchMode = false
        fullNameInput.isCursorVisible = false
        fullNameInput.isClickable = false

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

        loadSavedImage()
        loadProfile()
    }


    private fun chooseProfileImage(){
        imagePicker.launch(arrayOf("image/*"))
    }

    private fun loadSavedImage(){ val prefs = requireContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)



        val savedImageUri =
            prefs.getString(KEY_IMAGE_URI, null)

        if (!savedImageUri.isNullOrBlank()) {

            val uri = Uri.parse(savedImageUri)

            try {
                profileImage.setImageURI(uri)
                selectedImageUri = uri

            } catch (exception: Exception) {

                selectedImageUri = null

                prefs.edit()
                    .remove(KEY_IMAGE_URI)
                    .apply()
            }
        }
    }

    private fun loadProfile() {

        val accessToken = ResidentSession.accessToken

        if (accessToken.isNullOrBlank()) {

            Toast.makeText(
                requireContext(),
                "Please sign in to load your account details.",
                Toast.LENGTH_LONG
            ).show()

            return
        }

        saveProfileButton.isEnabled = false

        Thread {

            val result = ResidentApi.get(
                path = "/api/me/profile",
                token = accessToken
            )

            activity?.runOnUiThread {

                if (!isAdded) {
                    return@runOnUiThread
                }

                saveProfileButton.isEnabled = true

                if (result.statusCode in 200..299) {

                    try {

                        val profile = JSONObject(result.body)

                        val firstName = profile.optString(
                            "first_name",
                            ""
                        )

                        val lastName = profile.optString(
                            "last_name",
                            ""
                        )

                        val fullName = listOf(
                            firstName,
                            lastName
                        )
                            .filter { it.isNotBlank() }
                            .joinToString(" ")

                        fullNameInput.setText(fullName)

                        emailInput.setText(
                            profile.optString("email", "")
                        )

                        phoneInput.setText(
                            profile.optString(
                                "cellphone_number",
                                ""
                            )
                        )

                    } catch (exception: Exception) {

                        Toast.makeText(
                            requireContext(),
                            "Could not read your profile details.",
                            Toast.LENGTH_LONG
                        ).show()
                    }

                } else {

                    Toast.makeText(
                        requireContext(),
                        "Could not load profile " +
                                "(${result.statusCode}): " +
                                apiErrorText(result),
                        Toast.LENGTH_LONG
                    ).show()
                }
            }

        }.start()
    }

    private fun saveProfile() { val email =emailInput.text.toString().trim()
        if(!Patterns.EMAIL_ADDRESS.matcher(email).matches()){emailInput.error="Enter a valid email address."
            emailInput.requestFocus()
            return}

        val phoneNumber = phoneInput.text.toString().trim()

        if (!phoneNumber.matches(Regex("^[0-9]{10}$"))) {
            phoneInput.error =
                "Enter a 10-digit phone number without spaces."

            phoneInput.requestFocus()
            return
        }


        val accessToken = ResidentSession.accessToken

        if (accessToken.isNullOrBlank()) {

            Toast.makeText(
                requireContext(),
                "Please sign in again.",
                Toast.LENGTH_LONG
            ).show()

            return
        }

        val jsonBody=JSONObject().put("email",email).put("cellphone_number",phoneNumber).toString()
        saveProfileButton.isEnabled = false
        Thread{
            val result=ResidentApi.put(path = "/api/me/profile",token = accessToken,jsonBody = jsonBody)




            activity?.runOnUiThread {

                if (!isAdded) {
                    return@runOnUiThread
                }

                saveProfileButton.isEnabled = true

                if (result.statusCode in 200..299) {

                    selectedImageUri?.let { uri ->

                        requireContext()
                            .getSharedPreferences(
                                PREFS_NAME,
                                Context.MODE_PRIVATE
                            )
                            .edit()
                            .putString(
                                KEY_IMAGE_URI,
                                uri.toString()
                            )
                            .apply()
                    }

                    Toast.makeText(
                        requireContext(),
                        if (selectedImageUri != null) {
                            "Contact details saved. " +
                                    "Your photo is saved on this device."
                        } else {
                            "Contact details saved successfully."
                        },
                        Toast.LENGTH_LONG
                    ).show()

                } else {

                    Toast.makeText(
                        requireContext(),
                        "Could not save profile " +
                                "(${result.statusCode}): " +
                                apiErrorText(result),
                        Toast.LENGTH_LONG
                    ).show()
                }
            }

        }.start()
    }



    private fun apiErrorText(result:ApiResponse): String {return try{
    JSONObject(result.body).optString("detail").ifBlank { result.body }}
    catch (exception: Exception)
    {
        result.body.ifBlank { "No additional error details." }
    }}




    private fun returnToProfile(){
        val fragmentManager = parentFragmentManager
        if (fragmentManager.backStackEntryCount > 0) {
            fragmentManager.popBackStack()
        }else{
            fragmentManager.beginTransaction()
                .replace(R.id.container, ProfileFragment())
                .commit()
        }
        }
    }






