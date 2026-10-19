
package com.example.mobiles

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.TextView
import androidx.fragment.app.Fragment

class AboutAppFragment : Fragment() {

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(
            R.layout.fragment_about_app,
            container,
            false
        )
    }

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?
    ) {
        super.onViewCreated(view, savedInstanceState)

        val backButton = view.findViewById<TextView>(R.id.backBtn)

        backButton.setOnClickListener {
            parentFragmentManager.popBackStack()
        }

        val webPortalButton =
            view.findViewById<Button>(R.id.btn_web_portal)

        webPortalButton.setOnClickListener {

            val websiteUrl = "https://coj-billiong.infinityfree.io/login"

            val browserIntent = Intent(
                Intent.ACTION_VIEW,
                Uri.parse(websiteUrl)
            )

            startActivity(browserIntent)
        }
    }
}
