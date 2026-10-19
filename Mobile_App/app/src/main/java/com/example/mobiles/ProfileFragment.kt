package com.example.mobiles

import android.os.Bundle
import androidx.fragment.app.Fragment
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.content.Intent
import android.widget.LinearLayout
import androidx.appcompat.app.AlertDialog
import android.content.Context
import android.widget.TextView

private const val ARG_PARAM1 = "param1"
private const val ARG_PARAM2 = "param2"

class ProfileFragment : Fragment() {
    // TODO: Rename and change types of parameters
    private var param1: String? = null
    private var param2: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        arguments?.let {
            param1 = it.getString(ARG_PARAM1)
            param2 = it.getString(ARG_PARAM2)
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater, container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        // Inflate the layout for this fragment
        return inflater.inflate(R.layout.fragment_profile, container, false)
    }

    override fun onViewCreated(
        view:View,
    savedInstanceState: Bundle?
    ){ super.onViewCreated(view,savedInstanceState)


        view.findViewById<LinearLayout>(R.id.account_details).setOnClickListener{
openPage(AccountDetailsFragment())
        }
        view.findViewById<LinearLayout>(R.id.app_details).setOnClickListener{
openPage(AboutAppFragment())
        }
            view.findViewById<LinearLayout>(R.id.help).setOnClickListener{
openPage(HelpSupportFragment())
            }

            view.findViewById<LinearLayout>(R.id.logout).setOnClickListener{
                AlertDialog.Builder(requireContext())
                    .setTitle("Log out")
                    .setMessage("Are you sure you want to log out?")
                    .setNegativeButton("No", null)
                    .setPositiveButton("Yes") { _, _ ->
                        val intent = Intent(
                            requireContext(),
                            Login::class.java
                        )
                        intent.flags =
                            Intent.FLAG_ACTIVITY_NEW_TASK or
                                    Intent.FLAG_ACTIVITY_CLEAR_TASK
                        startActivity(intent)
                    }
                    .show()

        }
        refreshProfileEmail(view)
            }
    private fun openPage(fragment: Fragment){
        parentFragmentManager.beginTransaction()
            .replace(R.id.container, fragment)
            .addToBackStack(null)
            .commit()
    }


  private fun refreshProfileEmail(root: View) {
      val preferences = requireContext().getSharedPreferences(
          "user_prefs",
          Context.MODE_PRIVATE)

      val savedEmail = preferences.getString("user_email", "null")
      if (!savedEmail.isNullOrBlank()) {
          root.findViewById<TextView>(R.id.profile_email).text = savedEmail
      }
  }

        override fun onResume(){
        super.onResume()
            view?.let{ root ->
                refreshProfileEmail(root)

            }

        }

    companion object {

        @JvmStatic
        fun newInstance(param1: String, param2: String) =
            ProfileFragment().apply {
                arguments = Bundle().apply {
                    putString(ARG_PARAM1, param1)
                    putString(ARG_PARAM2, param2)
                }
            }
    }
}