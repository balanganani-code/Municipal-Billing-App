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
import org.json.JSONObject
import java.util.Locale
import androidx.core.view.isNotEmpty

class QueryFragment : Fragment() {

    private var selectedFileName: String? = null
    private lateinit var fileNameTextView: TextView
    private lateinit var queryContainer: LinearLayout
    companion object{ private const val MAX_FILE_SIZE_BYTES = 2L * 1024L * 1024L}
    private val filePicker = registerForActivityResult( ActivityResultContracts.OpenDocument()) { uri: Uri?->

        if(uri!=null){handleSelectedFile(uri) }}
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View? {
        return inflater.inflate(R.layout.fragment_query, container, false)}

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        val categorySpinner = view.findViewById<Spinner>(R.id.category_spinner)

        val issueDescriptionInput = view.findViewById<EditText>(R.id.issue_description)

        val contactSpinner=view.findViewById<Spinner>(R.id.spinner_contact)

        val uploadButton =view.findViewById<Button>(R.id.upload)

        fileNameTextView = view.findViewById(R.id.file_name)

        val submitButton = view.findViewById<Button>(R.id.submit_btn)

        queryContainer = view.findViewById(R.id.query_container)

        queryContainer.removeAllViews()
        val token = ResidentSession.accessToken
        if (token.isNullOrBlank()) {
            showQueryMessage("Please sign in to submit a query.")
        }
        else{loadQueries(token)}

        uploadButton.setOnClickListener{filePicker
            .launch(arrayOf("application/pdf", "image/png", "image/jpeg")
            )
        }

        submitButton.setOnClickListener {
            val category = categorySpinner.selectedItem.toString()?.trim().orEmpty()

            val description = issueDescriptionInput.text.toString()?.trim().orEmpty()

            val contactMethod = contactSpinner.selectedItem.toString()?.trim().orEmpty()

            if (category.isBlank()
                )
            {Toast.makeText(requireContext(),
                "Please select a category.",
                Toast.LENGTH_SHORT).show()
                return@setOnClickListener}

            if (description.isBlank()
                )
            { issueDescriptionInput
                .error="Please enter a description."

                issueDescriptionInput.requestFocus()
            }

            if(contactMethod.isBlank()
                )
            {Toast.makeText(requireContext(),
                "Please select a contact method.",
                Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }

            val accessToken = ResidentSession.accessToken

            if (accessToken.isNullOrBlank()
                )
            {Toast.makeText(requireContext(),
                "Please sign in again.",
                Toast.LENGTH_LONG).show()
                return@setOnClickListener
            }

            val jsonBody = JSONObject()
                .put("category",
                    category)
                .put("description",
                    description)
                .put("contact_method",
                    contactMethod)
                .toString()

            val attachmentWasSelected=!selectedFileName
                .isNullOrBlank()
            submitButton
                .isEnabled = false

            Thread{
                val result = ResidentApi
                    .post( path="/api/me/queries",
                        token=accessToken,
                        jsonBody=jsonBody)

                activity?.runOnUiThread {
                    if (!isAdded) {return@runOnUiThread}

                    submitButton.isEnabled = true
                    if (result.statusCode in 200..299) {
                        issueDescriptionInput.text.clear()
                        selectedFileName = null
                        fileNameTextView.text = "No file chosen"
                        loadQueries(accessToken)
                        val message = if (attachmentWasSelected) {
                            "Query submitted."
                        } else {
                            "Query submitted."
                        }
                        Toast.makeText(requireContext(), message, Toast.LENGTH_LONG).show()
                    } else {
                        Toast.makeText(
                            requireContext(),
                            "submission failed " +
                                    "(${result.statusCode}): " +
                                    apiErrorText(result),
                            Toast.LENGTH_LONG
                        ).show()}}

            }.start()}}

    private fun loadQueries(accessToken: String) {

        Thread { val result = ResidentApi.get(
            path = "/api/me/queries",
            token = accessToken)
            activity?.runOnUiThread {
                if (!isAdded) { return@runOnUiThread }
                if (result.statusCode !in 200..299) { Toast.makeText(
                    requireContext(),
                    "Could not load queries " +
                            "(${result.statusCode}): " +
                            apiErrorText(result),
                    Toast.LENGTH_LONG).show()
                    return@runOnUiThread }

                val queries = try {
                    JSONObject(result.body)
                        .optJSONArray("queries")
                } catch (exception: Exception) { null }
                if (queries == null)

                { Toast.makeText(
                    requireContext(),
                    "The server response did not contain " +
                            "the expected queries list.",
                    Toast.LENGTH_LONG).show()
                    return@runOnUiThread }

                queryContainer.removeAllViews()
                if (queries.length() == 0) {showQueryMessage("You have not submitted any queries yet.")
                    return@runOnUiThread}
                for (i in 0 until queries.length()) {
                    val item = queries.optJSONObject(i) ?: continue

                    val queryId = item.optString("query_id", "")

                    val reference = if (queryId.isNotBlank()) { "Q-$queryId" } else { "Saved query" }

                    val category = item.optString("category","Query")

                    val description = item.optString("description", "")

                    val status = item.optString("status", "Open")

                    addQueryCard(reference = reference, category = category, issueDescription = description, status = status)
                }
            }
        }.start()
    }

    private fun showQueryMessage(message: String) {

        queryContainer.removeAllViews()

        val messageView = TextView(requireContext()).apply {

            text = message
            textSize = 14f

            setTextColor(
                ContextCompat.getColor(
                    requireContext(),
                    R.color.description_text
                )
            )

            setPadding(
                dpToPx(12),
                dpToPx(12),
                dpToPx(12),
                dpToPx(12)
            )
        }

        queryContainer.addView(messageView)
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
                "Please choose a PDF, PNG or JPEG file.",
                Toast.LENGTH_SHORT
            ).show()

            return
        }

        val fileSize = getFileSize(uri)

        if (fileSize == null) {

            Toast.makeText(
                requireContext(),
                "Could not verify the file size. " +
                        "Please choose another file.",
                Toast.LENGTH_LONG
            ).show()

            return
        }

        if (fileSize > MAX_FILE_SIZE_BYTES) {

            Toast.makeText(
                requireContext(),
                "The file must not exceed 2 MB.",
                Toast.LENGTH_SHORT
            ).show()

            return
        }

        selectedFileName = fileName
        fileNameTextView.text = fileName

        Toast.makeText(
            requireContext(),
            "File cannot be uploaded.",
            Toast.LENGTH_LONG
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

                val nameIndex = cursor.getColumnIndex(
                    OpenableColumns.DISPLAY_NAME
                )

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

                val sizeIndex = cursor.getColumnIndex(
                    OpenableColumns.SIZE
                )

                if (
                    sizeIndex >= 0 &&
                    !cursor.isNull(sizeIndex)
                ) {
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
        status: String
    ) {

        if (queryContainer.isNotEmpty()) {

            val divider = View(requireContext()).apply {

                setBackgroundColor(
                    ContextCompat.getColor(
                        requireContext(),
                        R.color.description_text
                    )
                )
            }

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

            queryContainer.addView(
                divider,
                dividerParams
            )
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
            parent = queryEntry,
            text = category,
            size = 18f,
            colorResource = R.color.navy_blue,
            bold = true
        )

        addQueryText(
            parent = queryEntry,
            text = "Reference: $reference",
            size = 15f,
            colorResource = R.color.description_text
        )

        addQueryText(
            parent = queryEntry,
            text = "Status: $status",
            size = 15f,
            colorResource = R.color.description_text
        )

        addQueryText(
            parent = queryEntry,
            text = "Issue: $issueDescription",
            size = 15f,
            colorResource = R.color.description_text
        )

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
                setTypeface(
                    Typeface.DEFAULT,
                    Typeface.BOLD
                )
            }

            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )


            if (bold) {
                setPadding(
                    0,
                    0,
                    0,
                    dpToPx(4)
                )
            } else {
                setPadding(
                    0,
                    dpToPx(2),
                    0,
                    dpToPx(2)
                )
            }
        }

        parent.addView(textView)
    }

    private fun apiErrorText(result: ApiResponse): String {

        return try {

            JSONObject(result.body)
                .optString("detail")
                .ifBlank {
                    result.body
                }

        } catch (exception: Exception) {

            result.body.ifBlank {
                "No additional error details."
            }
        }
    }

    private fun dpToPx(dp: Int): Int {

        return (
                dp * resources.displayMetrics.density
                ).toInt()
    } }