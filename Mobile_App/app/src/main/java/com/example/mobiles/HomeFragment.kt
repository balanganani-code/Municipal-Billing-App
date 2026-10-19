
package com.example.mobiles

import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.fragment.app.Fragment
import com.google.android.material.button.MaterialButton

class HomeFragment : Fragment() {

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(
            R.layout.fragment_home,
            container,
            false
        )
    }

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?
    ) {
        super.onViewCreated(view, savedInstanceState)

        view.findViewById<MaterialButton>(R.id.payNow)
            .setOnClickListener {
                startActivity(
                    Intent(requireContext(), PaymentFragment::class.java)
                )
            }

        view.findViewById<MaterialButton>(R.id.viewBillButton)
            .setOnClickListener {
                openPage(BillsFragment())
            }

        view.findViewById<MaterialButton>(R.id.usageButton)
            .setOnClickListener {
                openPage(HelpSupportFragment())
            }

        view.findViewById<MaterialButton>(R.id.queryButton)
            .setOnClickListener {
                openPage(QueryFragment())
            }
    }

    private fun openPage(fragment: Fragment) {
        parentFragmentManager.beginTransaction()
            .replace(R.id.container, fragment)
            .addToBackStack(null)
            .commit()
    }
}
