
package com.example.mobiles

import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import com.google.android.material.card.MaterialCardView
import java.util.Locale

class BillsFragment : Fragment() {

    private var propertySpinner: Spinner? = null
    private var outstandingBalanceText: TextView? = null
    private var invoiceSummaryText: TextView? = null
    private var invoiceContainer: LinearLayout? = null

    private var selectedPropertyIndex = 0
    private var pendingPdfInvoice: Invoice? = null
    private var pendingPdfPropertyName = ""

    private enum class InvoiceStatus {
        PAID,
        UNPAID
    }

    private data class Charge(
        val name: String,
        val amount: Int
    )

    private data class Invoice(
        val month: String,
        val charges: List<Charge>,
        val status: InvoiceStatus,
        val dueDate: String,
        val paymentDate: String? = null
    ) {
        val total: Int
            get() = charges.sumOf { it.amount }
    }

    private data class Property(
        val label: String,
        val invoices: List<Invoice>
    )

    private val properties = listOf(
        Property(
            label = "Residential property - Example Street",
            invoices = listOf(
                Invoice(
                    month = "October 2026",
                    charges = listOf(
                        Charge("Water", 350),
                        Charge("Electricity", 900),
                        Charge("Property rates", 650),
                        Charge("Waste removal", 200),
                        Charge("Sanitation", 350)
                    ),
                    status = InvoiceStatus.UNPAID,
                    dueDate = "31 October 2026"
                ),
                Invoice(
                    month = "September 2026",
                    charges = listOf(
                        Charge("Water", 330),
                        Charge("Electricity", 820),
                        Charge("Property rates", 650),
                        Charge("Waste removal", 200),
                        Charge("Sanitation", 310)
                    ),
                    status = InvoiceStatus.PAID,
                    dueDate = "30 September 2026",
                    paymentDate = "25 September 2026"
                ),
                Invoice(
                    month = "August 2026",
                    charges = listOf(
                        Charge("Water", 310),
                        Charge("Electricity", 760),
                        Charge("Property rates", 650),
                        Charge("Waste removal", 200),
                        Charge("Sanitation", 260)
                    ),
                    status = InvoiceStatus.PAID,
                    dueDate = "31 August 2026",
                    paymentDate = "28 August 2026"
                )
            )
        ),
        Property(
            label = "Commercial property - Example Avenue",
            invoices = listOf(
                Invoice(
                    month = "October 2026",
                    charges = listOf(
                        Charge("Water", 680),
                        Charge("Electricity", 2100),
                        Charge("Property rates", 1300),
                        Charge("Waste removal", 380),
                        Charge("Sanitation", 400)
                    ),
                    status = InvoiceStatus.UNPAID,
                    dueDate = "31 October 2026"
                ),
                Invoice(
                    month = "September 2026",
                    charges = listOf(
                        Charge("Water", 620),
                        Charge("Electricity", 1900),
                        Charge("Property rates", 1300),
                        Charge("Waste removal", 350),
                        Charge("Sanitation", 350)
                    ),
                    status = InvoiceStatus.PAID,
                    dueDate = "30 September 2026",
                    paymentDate = "24 September 2026"
                ),
                Invoice(
                    month = "August 2026",
                    charges = listOf(
                        Charge("Water", 590),
                        Charge("Electricity", 1750),
                        Charge("Property rates", 1300),
                        Charge("Waste removal", 300),
                        Charge("Sanitation", 270)
                    ),
                    status = InvoiceStatus.PAID,
                    dueDate = "31 August 2026",
                    paymentDate = "27 August 2026"
                )
            )
        )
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
                        propertyName = pendingPdfPropertyName
                    )

                    Toast.makeText(
                        requireContext(),
                        "Invoice PDF saved successfully.",
                        Toast.LENGTH_LONG
                    ).show()

                } catch (_: Exception) {
                    Toast.makeText(
                        requireContext(),
                        "Could not save the PDF. Please try again.",
                        Toast.LENGTH_LONG
                    ).show()
                }

            } else if (uri == null) {
                Toast.makeText(
                    requireContext(),
                    "PDF saving cancelled.",
                    Toast.LENGTH_SHORT
                ).show()
            }

            pendingPdfInvoice = null
        }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {

        val view = inflater.inflate(
            R.layout.fragment_bills,
            container,
            false
        )

        propertySpinner =
            view.findViewById(R.id.propertySpinner)

        outstandingBalanceText =
            view.findViewById(R.id.outstandingBalanceText)

        invoiceSummaryText =
            view.findViewById(R.id.invoiceSummaryText)

        invoiceContainer =
            view.findViewById(R.id.invoiceContainer)

        val propertyNames = properties.map { it.label }

        val spinnerAdapter = ArrayAdapter(
            requireContext(),
            android.R.layout.simple_spinner_item,
            propertyNames
        )

        spinnerAdapter.setDropDownViewResource(
            android.R.layout.simple_spinner_dropdown_item
        )

        propertySpinner?.adapter = spinnerAdapter

        propertySpinner?.onItemSelectedListener =
            object : AdapterView.OnItemSelectedListener {

                override fun onItemSelected(
                    parent: AdapterView<*>?,
                    selectedView: View?,
                    position: Int,
                    id: Long
                ) {
                    selectedPropertyIndex = position
                    renderInvoices()
                }

                override fun onNothingSelected(
                    parent: AdapterView<*>?
                ) {
                }
            }

        selectedPropertyIndex = 0
        propertySpinner?.setSelection(0, false)

        renderInvoices()

        return view
    }

    private fun renderInvoices() {
        val container = invoiceContainer ?: return
        val property = properties[selectedPropertyIndex]

        container.removeAllViews()

        val unpaidInvoices = property.invoices.filter {
            it.status == InvoiceStatus.UNPAID
        }

        val outstandingTotal = unpaidInvoices.sumOf {
            it.total
        }

        val paidCount = property.invoices.count {
            it.status == InvoiceStatus.PAID
        }

        outstandingBalanceText?.text =
            formatMoney(outstandingTotal)

        invoiceSummaryText?.text =
            "${property.invoices.size} invoices • " +
                    "$paidCount paid • " +
                    "${unpaidInvoices.size} outstanding"

        property.invoices.forEachIndexed { index, invoice ->
            val invoiceCard = createInvoiceCard(
                invoice = invoice,
                expandedInitially = index == 0
            )

            container.addView(invoiceCard)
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
            setPadding(
                dp(16),
                dp(16),
                dp(16),
                dp(16)
            )
        }

        card.addView(content)

        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val monthColumn = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
        }

        val monthText = makeText(
            text = invoice.month,
            size = 17f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        val totalText = makeText(
            text = "Total: ${formatMoney(invoice.total)}",
            size = 15f,
            color = Color.parseColor("#263238"),
            bold = true
        )

        totalText.setPadding(0, dp(5), 0, 0)

        monthColumn.addView(monthText)
        monthColumn.addView(totalText)

        header.addView(
            monthColumn,
            LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                1f
            )
        )

        val isUnpaid = invoice.status == InvoiceStatus.UNPAID

        val statusText = makeText(
            text = if (isUnpaid) "Unpaid" else "Paid",
            size = 12f,
            color = if (isUnpaid) {
                Color.parseColor("#9C3D32")
            } else {
                Color.parseColor("#216E45")
            },
            bold = true
        )

        statusText.background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(20).toFloat()

            setColor(
                if (isUnpaid) {
                    Color.parseColor("#FCE8E6")
                } else {
                    Color.parseColor("#E1F3E7")
                }
            )
        }

        statusText.setPadding(
            dp(10),
            dp(6),
            dp(10),
            dp(6)
        )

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
            size = 25f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        arrowText.gravity = Gravity.CENTER

        header.addView(
            arrowText,
            LinearLayout.LayoutParams(
                dp(30),
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                marginStart = dp(4)
            }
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

        val breakdownTitle = makeText(
            text = "Charge breakdown",
            size = 15f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        details.addView(breakdownTitle)

        invoice.charges.forEach { charge ->
            val chargeRow = LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }

            val chargeName = makeText(
                text = charge.name,
                size = 14f,
                color = Color.parseColor("#4D566B")
            )

            val chargeAmount = makeText(
                text = formatMoney(charge.amount),
                size = 14f,
                color = Color.parseColor("#263238"),
                bold = true
            )

            chargeAmount.gravity = Gravity.END

            chargeRow.addView(
                chargeName,
                LinearLayout.LayoutParams(
                    0,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    1f
                )
            )

            chargeRow.addView(chargeAmount)

            details.addView(
                chargeRow,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    topMargin = dp(12)
                }
            )
        }

        val totalRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val totalLabel = makeText(
            text = "Total due",
            size = 15f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        val totalAmount = makeText(
            text = formatMoney(invoice.total),
            size = 17f,
            color = Color.parseColor("#23366F"),
            bold = true
        )

        totalAmount.gravity = Gravity.END

        totalRow.addView(
            totalLabel,
            LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                1f
            )
        )

        totalRow.addView(totalAmount)

        details.addView(
            totalRow,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(18)
            }
        )

        val dateText = if (isUnpaid) {
            "Payment due: ${invoice.dueDate}"
        } else {
            val paymentDate =
                invoice.paymentDate ?: "Payment recorded"

            "Paid on: $paymentDate"
        }

        val dateView = makeText(
            text = dateText,
            size = 13f,
            color = if (isUnpaid) {
                Color.parseColor("#9C3D32")
            } else {
                Color.parseColor("#216E45")
            },
            bold = true
        )

        details.addView(
            dateView,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(12)
            }
        )

        val actionRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val payButton = makeButton(
            text = if (isUnpaid) "Pay Now" else "Paid",
            backgroundColor = if (isUnpaid) {
                Color.parseColor("#23366F")
            } else {
                Color.parseColor("#E1F3E7")
            },
            textColor = if (isUnpaid) {
                Color.WHITE
            } else {
                Color.parseColor("#216E45")
            },
            enabled = isUnpaid
        )

        val queryButton = makeButton(
            text = "Query",
            backgroundColor = Color.parseColor("#526AA8"),
            textColor = Color.WHITE
        )

        actionRow.addView(
            payButton,
            LinearLayout.LayoutParams(
                0,
                dp(48),
                1f
            ).apply {
                marginEnd = dp(6)
            }
        )

        actionRow.addView(
            queryButton,
            LinearLayout.LayoutParams(
                0,
                dp(48),
                1f
            ).apply {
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
            val currentlyVisible =
                details.visibility == View.VISIBLE

            details.visibility = if (currentlyVisible) {
                View.GONE
            } else {
                View.VISIBLE
            }

            arrowText.text = if (currentlyVisible) {
                "⌄"
            } else {
                "⌃"
            }
        }

        payButton.setOnClickListener {
            Toast.makeText(
                requireContext(),
                "The payment screen still needs to be connected.",
                Toast.LENGTH_SHORT
            ).show()
        }

        queryButton.setOnClickListener {
            Toast.makeText(
                requireContext(),
                "Connect this button to your Query screen.",
                Toast.LENGTH_SHORT
            ).show()
        }

        downloadButton.setOnClickListener {
            requestInvoicePdf(invoice)
        }

        content.addView(details)

        return card
    }

    private fun requestInvoicePdf(invoice: Invoice) {
        pendingPdfInvoice = invoice
        pendingPdfPropertyName =
            properties[selectedPropertyIndex].label

        val safeMonth = invoice.month.replace(
            Regex("[^A-Za-z0-9_-]"),
            "_"
        )

        val fileName = "${safeMonth}_invoice.pdf"

        pdfCreator.launch(fileName)
    }

    private fun createInvoicePdf(
        uri: Uri,
        invoice: Invoice,
        propertyName: String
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

            val subtitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#526AA8")
                textSize = 16f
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
                "Municipal Invoice",
                40f,
                100f,
                subtitlePaint
            )

            canvas.drawText(
                "Property: $propertyName",
                40f,
                145f,
                normalPaint
            )

            canvas.drawText(
                "Billing month: ${invoice.month}",
                40f,
                173f,
                normalPaint
            )

            canvas.drawLine(
                40f,
                197f,
                555f,
                197f,
                linePaint
            )

            canvas.drawText(
                "Description",
                40f,
                228f,
                boldPaint
            )

            canvas.drawText(
                "Amount",
                445f,
                228f,
                boldPaint
            )

            var yPosition = 265f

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

                yPosition += 36f
            }

            canvas.drawLine(
                40f,
                yPosition,
                555f,
                yPosition,
                linePaint
            )

            yPosition += 36f

            canvas.drawText(
                "TOTAL",
                40f,
                yPosition,
                boldPaint
            )

            canvas.drawText(
                formatMoney(invoice.total),
                445f,
                yPosition,
                boldPaint
            )

            yPosition += 45f

            val statusLabel =
                if (invoice.status == InvoiceStatus.PAID) {
                    "PAID"
                } else {
                    "UNPAID"
                }

            canvas.drawText(
                "Status: $statusLabel",
                40f,
                yPosition,
                normalPaint
            )

            yPosition += 28f

            val paymentInformation =
                if (invoice.status == InvoiceStatus.PAID) {
                    val paymentDate =
                        invoice.paymentDate ?: "Payment recorded"

                    "Payment date: $paymentDate"
                } else {
                    "Payment due: ${invoice.dueDate}"
                }

            canvas.drawText(
                paymentInformation,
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

    private fun formatMoney(amount: Int): String {
        return "R" + String.format(
            Locale.US,
            "%,.2f",
            amount.toDouble()
        )
    }

    private fun dp(value: Int): Int {
        return (
                value * resources.displayMetrics.density
                ).toInt()
    }

    override fun onDestroyView() {
        propertySpinner = null
        outstandingBalanceText = null
        invoiceSummaryText = null
        invoiceContainer = null

        super.onDestroyView()
    }

    companion object {
        @JvmStatic
        fun newInstance(
            param1: String,
            param2: String
        ): BillsFragment {
            return BillsFragment().apply {
                arguments = Bundle().apply {
                    putString("param1", param1)
                    putString("param2", param2)
                }
            }
        }
    }
}
