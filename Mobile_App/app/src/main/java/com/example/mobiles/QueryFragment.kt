
package com.example.mobiles

import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import java.util.Locale

class QueryFragment : Fragment() {

    private var selectedFileName: String? = null

    private lateinit var fileNameTextView: TextView
    private lateinit var queryContainer: LinearLayout

    companion object {
        private const val MAX_FILE_SIZE_BYTES = 2L * 1024L * 1024L
    }

    private val filePicker =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->

            if (uri != null) {
                handleSelectedFile(uri)
            }
        }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(
            R.layout.fragment_query,
            container,
            false
        )
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val categorySpinner =
            view.findViewById<Spinner>(R.id.category_spinner)

        val issueDescriptionInput =
            view.findViewById<EditText>(R.id.issue_description)

        val contactSpinner =
            view.findViewById<Spinner>(R.id.spinner_contact)

        val uploadButton =
            view.findViewById<Button>(R.id.upload)

        fileNameTextView =
            view.findViewById(R.id.file_name)

        val submitButton =
            view.findViewById<Button>(R.id.submit_btn)

        queryContainer =
            view.findViewById(R.id.query_container)

        queryContainer.removeAllViews()

        addQueryCard(
            reference = "Q-001",
            category = "Incorrect Bill",
            issueDescription = "My bill appears higher than expected",
            contactMethod = "Email",
            attachmentName = null,
            status = "Pending"
        )

        uploadButton.setOnClickListener {
            filePicker.launch(
                arrayOf(
                    "application/pdf",
                    "image/png",
                    "image/jpeg"
                )
            )
        }

        submitButton.setOnClickListener {

            val category =
                categorySpinner.selectedItem?.toString()?.trim().orEmpty()

            val description =
                issueDescriptionInput.text.toString().trim()

            val contactMethod =
                contactSpinner.selectedItem?.toString()?.trim().orEmpty()

            if (category.isEmpty()) {
                Toast.makeText(
                    requireContext(),
                    "Please select a category",
                    Toast.LENGTH_SHORT
                ).show()

                return@setOnClickListener
            }

            if (description.isEmpty()) {
                issueDescriptionInput.error =
                    "Please enter a description"

                issueDescriptionInput.requestFocus()
                return@setOnClickListener
            }

            if (contactMethod.isEmpty()) {
                Toast.makeText(
                    requireContext(),
                    "Please select a contact method",
                    Toast.LENGTH_SHORT
                ).show()

                return@setOnClickListener
            }

            val reference =
                "Q-" + System.currentTimeMillis().toString().takeLast(7)

            addQueryCard(
                reference = reference,
                category = category,
                issueDescription = description,
                contactMethod = contactMethod,
                attachmentName = selectedFileName,
                status = "Pending"
            )

            issueDescriptionInput.text.clear()

            selectedFileName = null
            fileNameTextView.text = "No file chosen"

            Toast.makeText(
                requireContext(),
                "Query submitted successfully",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    private fun handleSelectedFile(uri: Uri) {

        val fileName = getFileName(uri)

        val mimeType = requireContext()
            .contentResolver
            .getType(uri)
            ?.lowercase(Locale.ROOT)

        val extension = fileName
            .substringAfterLast('.', "")
            .lowercase(Locale.ROOT)

        val allowedTypes = setOf(
            "application/pdf",
            "image/png",
            "image/jpeg"
        )

        val allowedExtensions = setOf(
            "pdf",
            "png",
            "jpg",
            "jpeg"
        )

        if (
            mimeType !in allowedTypes &&
            extension !in allowedExtensions
        ) {
            Toast.makeText(
                requireContext(),
                "Please choose a PDF, PNG or JPEG file",
                Toast.LENGTH_SHORT
            ).show()

            return
        }

        val fileSize = getFileSize(uri)

        if (fileSize == null) {
            Toast.makeText(
                requireContext(),
                "Could not verify the file size. Please choose another file.",
                Toast.LENGTH_LONG
            ).show()

            return
        }

        if (fileSize > MAX_FILE_SIZE_BYTES) {
            Toast.makeText(
                requireContext(),
                "The file must not exceed 2 MB",
                Toast.LENGTH_SHORT
            ).show()

            return
        }

        selectedFileName = fileName
        fileNameTextView.text = fileName

        Toast.makeText(
            requireContext(),
            "File selected successfully",
            Toast.LENGTH_SHORT
        ).show()
    }

    private fun getFileName(uri: Uri): String {

        var fileName: String? = null

        requireContext().contentResolver.query(
            uri,
            arrayOf(OpenableColumns.DISPLAY_NAME),
            null,
            null,
            null
        )?.use { cursor ->

            if (cursor.moveToFirst()) {
                val nameIndex =
                    cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)

                if (nameIndex >= 0) {
                    fileName = cursor.getString(nameIndex)
                }
            }
        }

        return fileName
            ?: uri.lastPathSegment?.substringAfterLast('/')
            ?: "Selected file"
    }

    private fun getFileSize(uri: Uri): Long? {

        val resolver = requireContext().contentResolver

        resolver.query(
            uri,
            arrayOf(OpenableColumns.SIZE),
            null,
            null,
            null
        )?.use { cursor ->

            if (cursor.moveToFirst()) {
                val sizeIndex =
                    cursor.getColumnIndex(OpenableColumns.SIZE)

                if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) {
                    return cursor.getLong(sizeIndex)
                }
            }
        }

        val assetLength = resolver
            .openAssetFileDescriptor(uri, "r")
            ?.use { it.length }

        return assetLength?.takeIf { it >= 0L }
    }

    private fun addQueryCard(
        reference: String,
        category: String,
        issueDescription: String,
        contactMethod: String,
        attachmentName: String?,
        status: String
    ) {

        if (queryContainer.childCount > 0) {

            val divider = View(requireContext())

            divider.setBackgroundColor(
                ContextCompat.getColor(
                    requireContext(),
                    R.color.description_text
                )
            )

            val dividerParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dpToPx(1)
            )

            dividerParams.setMargins(
                0,
                dpToPx(8),
                0,
                dpToPx(8)
            )

            queryContainer.addView(divider, dividerParams)
        }

        val queryEntry = LinearLayout(requireContext()).apply {
            orientation = LinearLayout.VERTICAL

            setPadding(
                dpToPx(12),
                dpToPx(12),
                dpToPx(12),
                dpToPx(12)
            )

            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        addQueryText(
            queryEntry,
            category,
            18f,
            R.color.blue,
            true
        )

        addQueryText(
            queryEntry,
            "Reference: $reference",
            15f,
            R.color.description_text
        )

        addQueryText(
            queryEntry,
            "Status: $status",
            15f,
            R.color.description_text
        )

        addQueryText(
            queryEntry,
            "Issue: $issueDescription",
            15f,
            R.color.description_text
        )

        addQueryText(
            queryEntry,
            "Preferred contact: $contactMethod",
            14f,
            R.color.description_text
        )

        if (!attachmentName.isNullOrBlank()) {
            addQueryText(
                queryEntry,
                "Attachment: $attachmentName",
                14f,
                R.color.description_text
            )
        }

        queryContainer.addView(queryEntry)
    }

    private fun addQueryText(
        parent: LinearLayout,
        text: String,
        size: Float,
        colorResource: Int,
        bold: Boolean = false
    ) {

        val textView = TextView(requireContext()).apply {

            this.text = text
            textSize = size

            setTextColor(
                ContextCompat.getColor(
                    requireContext(),
                    colorResource
                )
            )

            if (bold) {
                setTypeface(Typeface.DEFAULT, Typeface.BOLD)
            }

            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )

            if (bold) {
                setPadding(0, 0, 0, dpToPx(4))
            } else {
                setPadding(0, dpToPx(2), 0, dpToPx(2))
            }
        }

        parent.addView(textView)
    }

    private fun dpToPx(dp: Int): Int {
        return (dp * resources.displayMetrics.density).toInt()
    }
}
