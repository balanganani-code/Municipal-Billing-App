
package com.example.mobiles

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import com.microsoft.identity.client.IPublicClientApplication
import com.microsoft.identity.client.ISingleAccountPublicClientApplication
import com.microsoft.identity.client.PublicClientApplication
import com.microsoft.identity.client.exception.MsalException
import org.json.JSONObject
import java.security.PrivateKey

class ProfileFragment : Fragment() {

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View { return inflater.inflate(
            R.layout.fragment_profile,container,false)}

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) { super.onViewCreated(view, savedInstanceState)

        view.findViewById<LinearLayout>(
            R.id.account_details
        ).setOnClickListener {
            openPage(AccountDetailsFragment())
        }

        view.findViewById<LinearLayout>(
            R.id.app_details
        ).setOnClickListener {
            openPage(AboutAppFragment())
        }

        view.findViewById<LinearLayout>(
            R.id.help
        ).setOnClickListener {
            openPage(HelpSupportFragment())
        }

        view.findViewById<LinearLayout>(
            R.id.logout
        ).setOnClickListener {
            confirmLogout()
        }

        loadSavedImage(view)
    }

    override fun onResume() {
        super.onResume()

        view?.let { root ->
            loadProfile(root)
            loadSavedImage(root)
        }
    }

    private fun loadProfile(root: View) {

        val nameView = root.findViewById<TextView>(R.id.profile_name)
        val emailView = root.findViewById<TextView>(R.id.profile_email)
        val token = ResidentSession.accessToken
        if (token.isNullOrBlank()) { nameView.text = "Account unavailable"
            emailView.text = "Please sign in again"
            return }

        nameView.text = "Loading profile..."
        emailView.text = "Loading email..."

        Thread{ val result = ResidentApi.get(path="/api/me", token=token)

            activity?.runOnUiThread {

                if (
                    !isAdded ||
                    this@ProfileFragment.view !== root
                ) {
                    return@runOnUiThread
                }

                if (result.statusCode in 200..299) {

                    try {

                        val profile = JSONObject(result.body)
                        val firstName = profile.optString(
                            "first_name", "")
                        val lastName = profile.optString(
                            "last_name", "")
                        val fullName = listOf(firstName, lastName)
                            .filter { it.isNotBlank() }
                            .joinToString(" ")

                        nameView.text =
                            fullName.ifBlank { "Resident" }

                        emailView.text = profile.optString(
                            "email",
                            ""
                        ).ifBlank {
                            "No email available"
                        }

                    } catch (exception: Exception) {

                        nameView.text = "Profile unavailable"
                        emailView.text = "Could not read account details"

                        Log.e(
                            "ProfileFragment",
                            "Could not read profile response",
                            exception
                        )
                    }

                } else {

                    nameView.text = "Profile unavailable"
                    emailView.text = "Could not load account details"

                    Toast.makeText(
                        requireContext(),
                        "Could not load your profile " +
                                "(${result.statusCode}).",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }

        }.start()
    }

    private fun loadSavedImage(root: View) {
        val preferences = requireContext() .getSharedPreferences("MyPrefs", Context.MODE_PRIVATE )
        val savedImageUri = preferences.getString("profile_image_uri", null)
if(savedImageUri.isNullOrBlank()){return}


        try {

            root.findViewById<ImageView>(
                R.id.profile_image
            ).setImageURI(
                Uri.parse(savedImageUri)
            )

        } catch (exception: Exception) {

            Log.e(
                "ProfileFragment",
                "Could not load saved profile image",
                exception
            )
        }
    }

    private fun openPage(fragment: Fragment) {

        parentFragmentManager.beginTransaction()
            .replace(
                R.id.container,
                fragment
            )
            .addToBackStack(null)
            .commit()
    }

    private fun confirmLogout() {

        AlertDialog.Builder(requireContext())
            .setTitle("Log out")
            .setMessage(
                "Are you sure you want to log out of your account?"
            )
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Log out") { _, _ ->
                signOutResident()
            }
            .show()
    }

    private fun signOutResident() {

        ResidentSession.accessToken = null

        PublicClientApplication
            .createSingleAccountPublicClientApplication(
                requireContext().applicationContext,
                R.raw.auth_config_ciam_auth,

                object :
                    IPublicClientApplication
                    .ISingleAccountApplicationCreatedListener {

                    override fun onCreated(
                        application:
                        ISingleAccountPublicClientApplication
                    ) {

                        application.signOut(
                            object :
                                ISingleAccountPublicClientApplication
                                .SignOutCallback {

                                override fun onSignOut() {
                                    finishLogout()
                                }

                                override fun onError(
                                    exception: MsalException
                                ) {

                                    Log.e(
                                        "ProfileFragment",
                                        "Microsoft sign-out failed",
                                        exception
                                    )

                                    finishLogout()
                                }
                            }
                        )
                    }

                    override fun onError(
                        exception: MsalException
                    ) {

                        Log.e(
                            "ProfileFragment",
                            "Could not initialise Microsoft sign-out",
                            exception
                        )

                        finishLogout()
                    }
                }
            )
    }

    private fun finishLogout() {

        activity?.runOnUiThread {

            if (!isAdded) {
                return@runOnUiThread
            }

            ResidentSession.accessToken = null

            val intent = Intent(
                requireContext(),
                Login::class.java
            ).apply {

                flags =
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TASK
            }

            startActivity(intent)
        }
    }
}
