
package com.example.mobiles

import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import com.google.android.material.card.MaterialCardView
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

class BillsFragment : Fragment() {

    private var billsRoot: View? = null
    private var residentNameText: TextView? = null
    private var propertyAddressText: TextView? = null
    private var outstandingBalanceText: TextView? = null
    private var invoiceSummaryText: TextView? = null
    private var pageMessageText: TextView? = null
    private var retryBillsButton: Button? = null
    private var invoiceContainer: LinearLayout? = null

    private var selectedPropertyAddress = ""
    private var pendingPdfInvoice: Invoice? = null
    private var pendingPdfAddress = ""

    private data class Property(
        val id: Int,
        val address: String
    )

    private data class Charge(
        val name: String,
        val amount: Double
    )

    private data class Invoice(
        val id: Int,
        val generatedDate: String,
        val dueDate: String,
        val amount: Double,
        val status: String,
        val charges: List<Charge>,
        val paidAmount: Double,
        val lastPaymentDate: String?
    ) {
        val outstanding: Double
            get() = (amount - paidAmount).coerceAtLeast(0.0)

        val isPaid: Boolean
            get() = outstanding < 0.01 || status.equals("Paid", true)
    }

    private data class BillsData(
        val residentName: String,
        val property: Property?,
        val invoices: List<Invoice>
    )

    private val pdfCreator =
        registerForActivityResult(
            ActivityResultContracts.CreateDocument("application/pdf")
        ) { uri: Uri? ->

            val invoice = pendingPdfInvoice

            if (uri != null && invoice != null) {
                try {
                    createInvoicePdf(
                        uri = uri,
                        invoice = invoice,
                        propertyAddress = pendingPdfAddress
                    )

                    Toast.makeText(
                        requireContext(),
                        "Invoice PDF saved successfully.",
                        Toast.LENGTH_LONG
                    ).show()

                } catch (exception: Exception) {
                    Toast.makeText(
                        requireContext(),
                        "Could not save the invoice PDF.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }

            pendingPdfInvoice = null
        }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(
            R.layout.fragment_bills,
            container,
            false
        )
    }

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?
    ) {
        super.onViewCreated(view, savedInstanceState)

        billsRoot = view

        residentNameText = view.findViewById(R.id.residentNameText)
        propertyAddressText = view.findViewById(R.id.propertyAddressText)
        outstandingBalanceText =
            view.findViewById(R.id.outstandingBalanceText)
        invoiceSummaryText = view.findViewById(R.id.invoiceSummaryText)
        pageMessageText = view.findViewById(R.id.pageMessageText)
        retryBillsButton = view.findViewById(R.id.retryBillsButton)
        invoiceContainer = view.findViewById(R.id.invoiceContainer)

        retryBillsButton?.setOnClickListener {
            loadBills(view)
        }

        loadBills(view)
    }

    private fun loadBills(root: View) {
        invoiceContainer?.removeAllViews()

        pageMessageText?.text = "Loading your bills..."
        pageMessageText?.visibility = View.VISIBLE
        retryBillsButton?.visibility = View.GONE

        val token = ResidentSession.accessToken

        if (token.isNullOrBlank()) {
            showError(
                root,
                "Your session has expired. Please sign in again."
            )
            return
        }

        Thread {
            try {
                val data = fetchBills(token)

                activity?.runOnUiThread {
                    if (!isAdded || billsRoot !== root) {
                        return@runOnUiThread
                    }

                    displayBills(root, data)
                }

            } catch (exception: Exception) {
                activity?.runOnUiThread {
                    if (!isAdded || billsRoot !== root) {
                        return@runOnUiThread
                    }

                    showError(
                        root,
                        exception.message ?: "Could not load your bills."
                    )
                }
            }
        }.start()
    }

    private fun fetchBills(token: String): BillsData {
        val propertyResponse = ResidentApi.get(
            path = "/api/me/properties",
            token = token
        )

        checkResponse(
            propertyResponse,
            "Could not load your property"
        )

        val propertyPayload = JSONObject(propertyResponse.body)

        val residentName = listOf(
            propertyPayload.optString("first_name", ""),
            propertyPayload.optString("last_name", "")
        ).filter { it.isNotBlank() }
            .joinToString(" ")
            .ifBlank { "Resident" }

        val propertyArray =
            propertyPayload.optJSONArray("properties") ?: JSONArray()

        if (propertyArray.length() == 0) {
            return BillsData(
                residentName = residentName,
                property = null,
                invoices = emptyList()
            )
        }

        val propertyObject = propertyArray.getJSONObject(0)
        val propertyId = propertyObject.optInt("property_id", -1)

        if (propertyId < 0) {
            throw IllegalStateException(
                "The property information did not contain a property ID."
            )
        }

        val address = listOf(
            propertyObject.optString("street_address", ""),
            propertyObject.optString("suburb", ""),
            propertyObject.optString("city", ""),
            propertyObject.optString("postal_code", "")
        ).filter {
            it.isNotBlank() && it != "null"
        }.joinToString(", ")
            .ifBlank { "Address unavailable" }

        val property = Property(
            id = propertyId,
            address = address
        )

        val invoiceResponse = ResidentApi.get(
            path = "/api/me/invoices",
            token = token
        )

        checkResponse(
            invoiceResponse,
            "Could not load invoices"
        )

        val paymentResponse = ResidentApi.get(
            path = "/api/me/payments",
            token = token
        )

        checkResponse(
            paymentResponse,
            "Could not load payment history"
        )

        val paymentPayload = JSONObject(paymentResponse.body)
        val paymentArray =
            paymentPayload.optJSONArray("payments") ?: JSONArray()

        val paidTotals = mutableMapOf<Int, Double>()
        val paymentDates = mutableMapOf<Int, String>()

        for (index in 0 until paymentArray.length()) {
            val payment = paymentArray.optJSONObject(index) ?: continue

            val invoiceId = payment.optInt("invoice_id", -1)
            if (invoiceId < 0) continue

            val amount = payment.optDouble("amount", 0.0)

            paidTotals[invoiceId] =
                (paidTotals[invoiceId] ?: 0.0) + amount

            if (!paymentDates.containsKey(invoiceId)) {
                paymentDates[invoiceId] =
                    payment.optString("date_paid", "")
            }
        }

        val invoicePayload = JSONObject(invoiceResponse.body)
        val invoiceArray =
            invoicePayload.optJSONArray("invoices") ?: JSONArray()

        val invoices = mutableListOf<Invoice>()

        for (index in 0 until invoiceArray.length()) {
            val invoiceObject =
                invoiceArray.optJSONObject(index) ?: continue

            if (invoiceObject.optInt("property_id", -1) != property.id) {
                continue
            }

            val invoiceId = invoiceObject.optInt("invoice_id", -1)
            if (invoiceId < 0) continue

            val detailResponse = ResidentApi.get(
                path = "/api/me/invoices/$invoiceId",
                token = token
            )

            val charges = if (detailResponse.statusCode in 200..299) {
                readCharges(JSONObject(detailResponse.body))
            } else {
                emptyList()
            }

            invoices.add(
                Invoice(
                    id = invoiceId,
                    generatedDate = invoiceObject.optString(
                        "generated_date", ""
                    ),
                    dueDate = invoiceObject.optString(
                        "due_date", ""
                    ),
                    amount = invoiceObject.optDouble("amount", 0.0),
                    status = invoiceObject.optString("status", "Unpaid"),
                    charges = charges,
                    paidAmount = paidTotals[invoiceId] ?: 0.0,
                    lastPaymentDate = paymentDates[invoiceId]
                )
            )
        }

        return BillsData(
            residentName = residentName,
            property = property,
            invoices = invoices.sortedByDescending {
                it.generatedDate
            }
        )
    }

    private fun readCharges(invoiceObject: JSONObject): List<Charge> {
        val items = invoiceObject.optJSONArray("items") ?: JSONArray()
        val charges = mutableListOf<Charge>()

        for (index in 0 until items.length()) {
            val item = items.optJSONObject(index) ?: continue

            val serviceType = item.optString(
                "service_type",
                "Municipal service"
            ).lowercase(Locale.ROOT)

            val chargeName = when (serviceType) {
                "water" -> "Water"
                "electricity" -> "Electricity"
                "sewage" -> "Sanitation"
                "waste" -> "Waste removal"
                "rate" -> "Property rates"
                else -> serviceType.replaceFirstChar {
                    it.uppercase(Locale.ROOT)
                }
            }

            charges.add(
                Charge(
                    name = chargeName,
                    amount = item.optDouble("amount", 0.0)
                )
            )
        }

        return charges
    }

    private fun checkResponse(
        response: ApiResponse,
        action: String
    ) {
        if (response.statusCode !in 200..299) {
            val detail = try {
                JSONObject(response.body).optString("detail", "")
            } catch (exception: Exception) {
                response.body
            }

            val message = when (response.statusCode) {
                -1 -> "Network request failed."
                401 -> "Please sign in again."
                403 -> "Your account does not have permission to access this information."
                404 -> "No matching account or record was found."
                else -> detail.ifBlank {
                    "Server response: ${response.statusCode}"
                }
            }

            throw IllegalStateException("$action. $message")
        }
    }

    private fun displayBills(
        root: View,
        data: BillsData
    ) {
        residentNameText?.text = data.residentName

        invoiceContainer?.removeAllViews()

        val property = data.property

        if (property == null) {
            propertyAddressText?.text =
                "No property is linked to this account."

            outstandingBalanceText?.text = formatMoney(0.0)
            invoiceSummaryText?.text = "No billing records available"



            pageMessageText?.visibility = View.VISIBLE
            retryBillsButton?.visibility = View.GONE
            return
        }

        selectedPropertyAddress = property.address
        propertyAddressText?.text = property.address

        val unpaidInvoices = data.invoices.filter { !it.isPaid }

        val outstandingTotal = unpaidInvoices.sumOf {
            it.outstanding
        }

        val paidCount = data.invoices.count { it.isPaid }

        outstandingBalanceText?.text =
            formatMoney(outstandingTotal)

        invoiceSummaryText?.text =
            "${data.invoices.size} invoices • " +
                    "$paidCount paid • " +
                    "${unpaidInvoices.size} outstanding"

        if (data.invoices.isEmpty()) {
            pageMessageText?.text =
                "No invoices have been found for this property yet."

            pageMessageText?.visibility = View.VISIBLE
            retryBillsButton?.visibility = View.GONE
            return
        }

        pageMessageText?.visibility = View.GONE
        retryBillsButton?.visibility = View.GONE

        data.invoices.forEachIndexed { index, invoice ->
            invoiceContainer?.addView(
                createInvoiceCard(
                    invoice = invoice,
                    expandedInitially = index == 0
                )
            )
        }
    }

    private fun showError(root: View, message: String) {
        pageMessageText?.text = message
        pageMessageText?.visibility = View.VISIBLE
        retryBillsButton?.visibility = View.VISIBLE

        if (residentNameText?.text.isNullOrBlank()) {
            residentNameText?.text = "Resident"
        }
    }

    private fun createInvoiceCard(
        invoice: Invoice,
        expandedInitially: Boolean
    ): View {
        val context = requireContext()

        val card = MaterialCardView(context).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(14)
            }

            radius = dp(14).toFloat()
            cardElevation = dp(2).toFloat()
            strokeWidth = dp(1)
            strokeColor = Color.parseColor("#D8DEEF")
            setCardBackgroundColor(Color.WHITE)
        }

        val content = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }

        card.addView(content)

        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val titleColumn = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
        }

        val titleText = makeText(
            text = "Invoice #${invoice.id}",
            size = 17f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        val dateText = makeText(
            text = "Generated: ${formatDate(invoice.generatedDate)}",
            size = 13f,
            color = Color.parseColor("#4D566B")
        )

        dateText.setPadding(0, dp(5), 0, 0)

        val totalText = makeText(
            text = "Invoice total: ${formatMoney(invoice.amount)}",
            size = 14f,
            color = Color.parseColor("#263238"),
            bold = true
        )

        totalText.setPadding(0, dp(5), 0, 0)

        titleColumn.addView(titleText)
        titleColumn.addView(dateText)
        titleColumn.addView(totalText)

        header.addView(
            titleColumn,
            LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                1f
            )
        )

        val statusText = makeText(
            text = if (invoice.isPaid) "Paid" else "Unpaid",
            size = 12f,
            color = if (invoice.isPaid) {
                Color.parseColor("#216E45")
            } else {
                Color.parseColor("#9C3D32")
            },
            bold = true
        )

        statusText.background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(20).toFloat()

            setColor(
                if (invoice.isPaid) {
                    Color.parseColor("#E1F3E7")
                } else {
                    Color.parseColor("#FCE8E6")
                }
            )
        }

        statusText.setPadding(dp(10), dp(6), dp(10), dp(6))

        header.addView(
            statusText,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                marginStart = dp(8)
            }
        )

        val arrowText = makeText(
            text = if (expandedInitially) "⌃" else "⌄",
            size = 24f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        arrowText.gravity = Gravity.CENTER

        header.addView(
            arrowText,
            LinearLayout.LayoutParams(
                dp(28),
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        )

        content.addView(header)

        val details = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            visibility = if (expandedInitially) {
                View.VISIBLE
            } else {
                View.GONE
            }
        }

        val divider = View(context).apply {
            setBackgroundColor(Color.parseColor("#E6EAF5"))
        }

        details.addView(
            divider,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(1)
            ).apply {
                topMargin = dp(14)
                bottomMargin = dp(14)
            }
        )

        details.addView(
            makeText(
                text = "Charge breakdown",
                size = 15f,
                color = Color.parseColor("#23366F"),
                bold = true
            )
        )

        if (invoice.charges.isEmpty()) {
            val noChargesText = makeText(
                text = "No itemised charge details were returned for this invoice.",
                size = 13f,
                color = Color.parseColor("#4D566B")
            )

            noChargesText.setPadding(0, dp(10), 0, 0)
            details.addView(noChargesText)

        } else {
            invoice.charges.forEach { charge ->
                val row = LinearLayout(context).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }

                row.addView(
                    makeText(
                        text = charge.name,
                        size = 14f,
                        color = Color.parseColor("#4D566B")
                    ),
                    LinearLayout.LayoutParams(
                        0,
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        1f
                    )
                )

                val amountText = makeText(
                    text = formatMoney(charge.amount),
                    size = 14f,
                    color = Color.parseColor("#263238"),
                    bold = true
                )

                amountText.gravity = Gravity.END
                row.addView(amountText)

                details.addView(
                    row,
                    LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply {
                        topMargin = dp(12)
                    }
                )
            }
        }

        details.addView(
            makeText(
                text = "Invoice total: ${formatMoney(invoice.amount)}",
                size = 15f,
                color = Color.parseColor("#23366F"),
                bold = true
            ).apply {
                setPadding(0, dp(18), 0, dp(4))
            }
        )

        if (!invoice.isPaid) {
            details.addView(
                makeText(
                    text = "Remaining balance: ${formatMoney(invoice.outstanding)}",
                    size = 15f,
                    color = Color.parseColor("#9C3D32"),
                    bold = true
                ).apply {
                    setPadding(0, dp(6), 0, 0)
                }
            )
        }

        val invoiceDateLabel = if (invoice.isPaid) {
            val paidDate = invoice.lastPaymentDate

            if (!paidDate.isNullOrBlank()) {
                "Last payment recorded: ${formatDate(paidDate)}"
            } else {
                "This invoice is marked as paid."
            }
        } else {
            "Payment due: ${formatDate(invoice.dueDate)}"
        }

        details.addView(
            makeText(
                text = invoiceDateLabel,
                size = 13f,
                color = if (invoice.isPaid) {
                    Color.parseColor("#216E45")
                } else {
                    Color.parseColor("#9C3D32")
                },
                bold = true
            ).apply {
                setPadding(0, dp(12), 0, 0)
            }
        )

        val actionRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val payButton = makeButton(
            text = if (invoice.isPaid) "Paid" else "Pay Now",
            backgroundColor = if (invoice.isPaid) {
                Color.parseColor("#E1F3E7")
            } else {
                Color.parseColor("#23366F")
            },
            textColor = if (invoice.isPaid) {
                Color.parseColor("#216E45")
            } else {
                Color.WHITE
            },
            enabled = !invoice.isPaid
        )

        val queryButton = makeButton(
            text = "Query",
            backgroundColor = Color.parseColor("#526AA8"),
            textColor = Color.WHITE
        )

        actionRow.addView(
            payButton,
            LinearLayout.LayoutParams(0, dp(48), 1f).apply {
                marginEnd = dp(6)
            }
        )

        actionRow.addView(
            queryButton,
            LinearLayout.LayoutParams(0, dp(48), 1f).apply {
                marginStart = dp(6)
            }
        )

        details.addView(
            actionRow,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(18)
            }
        )

        val downloadButton = makeButton(
            text = "Download invoice (PDF)",
            backgroundColor = Color.parseColor("#E7EAF6"),
            textColor = Color.parseColor("#23366F")
        )

        details.addView(
            downloadButton,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(48)
            ).apply {
                topMargin = dp(10)
            }
        )

        header.setOnClickListener {
            val currentlyVisible = details.visibility == View.VISIBLE

            details.visibility = if (currentlyVisible) {
                View.GONE
            } else {
                View.VISIBLE
            }

            arrowText.text = if (currentlyVisible) "⌄" else "⌃"
        }

        payButton.setOnClickListener {
            parentFragmentManager.beginTransaction()
                .replace(
                    R.id.container,
                    PaymentFragment.newInstanceForInvoice(invoice.id)
                )
                .addToBackStack(null)
                .commit()
        }

        queryButton.setOnClickListener {
            parentFragmentManager.beginTransaction()
                .replace(R.id.container, QueryFragment())
                .addToBackStack(null)
                .commit()
        }

        downloadButton.setOnClickListener {
            pendingPdfInvoice = invoice
            pendingPdfAddress = selectedPropertyAddress
            pdfCreator.launch("Invoice_${invoice.id}.pdf")
        }

        content.addView(details)

        return card
    }

    private fun createInvoicePdf(
        uri: Uri,
        invoice: Invoice,
        propertyAddress: String
    ) {
        val document = PdfDocument()

        try {
            val pageInfo = PdfDocument.PageInfo.Builder(
                595,
                842,
                1
            ).create()

            val page = document.startPage(pageInfo)
            val canvas: Canvas = page.canvas

            val headingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#23366F")
                textSize = 22f
                typeface = Typeface.create(
                    Typeface.DEFAULT,
                    Typeface.BOLD
                )
            }

            val normalPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#263238")
                textSize = 13f
            }

            val boldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#23366F")
                textSize = 15f
                typeface = Typeface.create(
                    Typeface.DEFAULT,
                    Typeface.BOLD
                )
            }

            val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#D8DEEF")
                strokeWidth = 1.5f
            }

            canvas.drawText(
                "CITY OF JOHANNESBURG",
                40f,
                65f,
                headingPaint
            )

            canvas.drawText(
                "Municipal Invoice #${invoice.id}",
                40f,
                100f,
                boldPaint
            )

            canvas.drawText(
                "Property: $propertyAddress",
                40f,
                140f,
                normalPaint
            )

            canvas.drawText(
                "Generated: ${formatDate(invoice.generatedDate)}",
                40f,
                168f,
                normalPaint
            )

            canvas.drawText(
                "Due date: ${formatDate(invoice.dueDate)}",
                40f,
                196f,
                normalPaint
            )

            canvas.drawLine(
                40f,
                218f,
                555f,
                218f,
                linePaint
            )

            canvas.drawText("Description", 40f, 250f, boldPaint)
            canvas.drawText("Amount", 445f, 250f, boldPaint)

            var yPosition = 285f

            if (invoice.charges.isEmpty()) {
                canvas.drawText(
                    "No itemised charges available.",
                    40f,
                    yPosition,
                    normalPaint
                )
                yPosition += 36f
            } else {
                invoice.charges.forEach { charge ->
                    canvas.drawText(
                        charge.name,
                        40f,
                        yPosition,
                        normalPaint
                    )

                    canvas.drawText(
                        formatMoney(charge.amount),
                        445f,
                        yPosition,
                        normalPaint
                    )

                    yPosition += 32f
                }
            }

            canvas.drawLine(
                40f,
                yPosition,
                555f,
                yPosition,
                linePaint
            )

            yPosition += 35f

            canvas.drawText(
                "Invoice total",
                40f,
                yPosition,
                boldPaint
            )

            canvas.drawText(
                formatMoney(invoice.amount),
                445f,
                yPosition,
                boldPaint
            )

            yPosition += 32f

            canvas.drawText(
                "Remaining balance: ${formatMoney(invoice.outstanding)}",
                40f,
                yPosition,
                normalPaint
            )

            yPosition += 28f

            canvas.drawText(
                "Status: ${if (invoice.isPaid) "Paid" else "Unpaid"}",
                40f,
                yPosition,
                normalPaint
            )

            canvas.drawText(
                "Generated from My CoJ",
                40f,
                790f,
                normalPaint
            )

            document.finishPage(page)

            val outputStream =
                requireContext().contentResolver.openOutputStream(uri)
                    ?: throw IllegalStateException(
                        "Unable to open the selected file."
                    )

            outputStream.use {
                document.writeTo(it)
            }

        } finally {
            document.close()
        }
    }

    private fun makeText(
        text: String,
        size: Float,
        color: Int,
        bold: Boolean = false
    ): TextView {
        return TextView(requireContext()).apply {
            this.text = text
            textSize = size
            setTextColor(color)

            if (bold) {
                setTypeface(null, Typeface.BOLD)
            }
        }
    }

    private fun makeButton(
        text: String,
        backgroundColor: Int,
        textColor: Int,
        enabled: Boolean = true
    ): Button {
        return Button(requireContext()).apply {
            this.text = text
            isAllCaps = false
            isEnabled = enabled
            textSize = 14f
            setTextColor(textColor)

            backgroundTintList =
                ColorStateList.valueOf(backgroundColor)

            minimumHeight = dp(48)
            minHeight = dp(48)
        }
    }

    private fun formatMoney(amount: Double): String {
        return String.format(
            Locale.US,
            "R%,.2f",
            amount
        )
    }

    private fun formatDate(value: String): String {
        if (value.isBlank() || value == "null") {
            return "Not available"
        }

        return try {
            val date = LocalDate.parse(value.take(10))

            date.format(
                DateTimeFormatter.ofPattern(
                    "d MMMM yyyy",
                    Locale.ENGLISH
                )
            )
        } catch (exception: Exception) {
            value
        }
    }

    private fun dp(value: Int): Int {
        return (
                value * resources.displayMetrics.density
                ).toInt()
    }

    override fun onDestroyView() {
        billsRoot = null
        residentNameText = null
        propertyAddressText = null
        outstandingBalanceText = null
        invoiceSummaryText = null
        pageMessageText = null
        retryBillsButton = null
        invoiceContainer = null

        super.onDestroyView()}}
