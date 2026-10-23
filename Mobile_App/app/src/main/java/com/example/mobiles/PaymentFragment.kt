
package com.example.mobiles

import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.RadioGroup
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import org.json.JSONObject
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class PaymentFragment : Fragment(R.layout.fragment_payment) {

    private var amountDue: BigDecimal = BigDecimal.ZERO
    private var selectedInvoiceId: Int? = null
    private var requestedInvoiceId: Int? = null

    private lateinit var amountDueText: TextView
    private lateinit var servicesText: TextView
    private lateinit var remainingBalanceText: TextView
    private lateinit var paymentDateText: TextView
    private lateinit var paymentMethodGroup: RadioGroup
    private lateinit var confirmPaymentBtn: Button
    private lateinit var amountInput: EditText

    companion object {
        private const val ARG_AMOUNT_DUE = "arg_amount_due"
        private const val ARG_SERVICES = "arg_services"
        private const val ARG_INVOICE_ID = "arg_invoice_id"

        private const val DEFAULT_AMOUNT_DUE = 2000.0

        private const val DEFAULT_SERVICES =
            "Water, Electricity, Refuse removal, Property rates"

        fun newInstance(
            amountDue: Double = DEFAULT_AMOUNT_DUE,
            servicesForPayment: String = DEFAULT_SERVICES
        ): PaymentFragment {

            return PaymentFragment().apply {
                arguments = Bundle().apply {
                    putDouble(ARG_AMOUNT_DUE, amountDue)
                    putString(ARG_SERVICES, servicesForPayment)
                }
            }}

        fun newInstanceForInvoice(
            invoiceId: Int
        ): PaymentFragment {

            return PaymentFragment().apply {
                arguments = Bundle().apply {
                    putInt(ARG_INVOICE_ID, invoiceId)
                }
            }
        }
    }

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?
    ) {
        super.onViewCreated(view, savedInstanceState)

        amountDueText =
            view.findViewById(R.id.amountDue)

        paymentDateText =
            view.findViewById(R.id.paymentDate)

        servicesText =
            view.findViewById(R.id.servicesOnBill)

        remainingBalanceText =
            view.findViewById(R.id.remainingBalance)

        paymentMethodGroup =
            view.findViewById(R.id.paymentMethodGroup)

        confirmPaymentBtn =
            view.findViewById(R.id.confirmPaymentBtn)

        amountInput =
            view.findViewById(R.id.amountInput)

        requestedInvoiceId = arguments
            ?.getInt(ARG_INVOICE_ID, -1)
            ?.takeIf { it > 0 }

        val dateFormatter = SimpleDateFormat(
            "dd MMMM yyyy",
            Locale("en", "ZA")
        )

        paymentDateText.text =
            dateFormatter.format(Date())

        amountDueText.text = "Loading..."
        servicesText.text = "Loading invoice..."
        remainingBalanceText.text = "Loading..."

        confirmPaymentBtn.isEnabled = false
        confirmPaymentBtn.text = "Loading invoice..."

        amountInput.addTextChangedListener(
            object : TextWatcher {

                override fun beforeTextChanged(
                    s: CharSequence?,
                    start: Int,
                    count: Int,
                    after: Int
                ) {
                }

                override fun onTextChanged(
                    s: CharSequence?,
                    start: Int,
                    before: Int,
                    count: Int
                ) {
                    updateRemainingBalance()
                }

                override fun afterTextChanged(
                    s: Editable?
                ) {
                }
            }
        )

        confirmPaymentBtn.setOnClickListener {
            processDemoPayment()
        }

        view.findViewById<TextView>(R.id.backBtn)
            .setOnClickListener {

                val returned =
                    parentFragmentManager.popBackStackImmediate()

                if (!returned) {
                    requireActivity()
                        .onBackPressedDispatcher
                        .onBackPressed()
                }
            }

        loadOutstandingInvoice()
    }

    private fun loadOutstandingInvoice() {

        val token = ResidentSession.accessToken

        if (token.isNullOrBlank()) {

            amountDue = BigDecimal.ZERO
            amountDueText.text = formatCurrency(amountDue)
            servicesText.text = "Please sign in to continue."
            remainingBalanceText.text = formatCurrency(amountDue)

            confirmPaymentBtn.isEnabled = false
            confirmPaymentBtn.text = "Sign in required"

            return
        }

        Thread {

            val result = ResidentApi.get(
                path = "/api/me/summary",
                token = token
            )

            val invoice = if (result.statusCode in 200..299) {
                try {
                    findOutstandingInvoice(
                        result.body,
                        requestedInvoiceId
                    )
                } catch (exception: Exception) {
                    null
                }
            } else {
                null
            }

            activity?.runOnUiThread {

                if (!isAdded) {
                    return@runOnUiThread
                }

                if (result.statusCode !in 200..299) {

                    amountDueText.text = "Unavailable"
                    servicesText.text = "Could not load the invoice."
                    remainingBalanceText.text = "Unavailable"

                    confirmPaymentBtn.isEnabled = false
                    confirmPaymentBtn.text = "Payment unavailable"

                    android.widget.Toast.makeText(
                        requireContext(),
                        "Could not load invoices " +
                                "(${result.statusCode}): " +
                                apiErrorText(result),
                        android.widget.Toast.LENGTH_LONG
                    ).show()

                    return@runOnUiThread
                }

                if (invoice == null) {

                    selectedInvoiceId = null
                    amountDue = BigDecimal.ZERO

                    amountDueText.text = formatCurrency(amountDue)

                    servicesText.text =
                        if (requestedInvoiceId != null) {
                            "No outstanding balance found for " +
                                    "invoice #$requestedInvoiceId."
                        } else {
                            "No outstanding invoices were found " +
                                    "for your account."
                        }

                    remainingBalanceText.text = formatCurrency(amountDue)

                    confirmPaymentBtn.isEnabled = false
                    confirmPaymentBtn.text = "No Balance Due"

                    return@runOnUiThread
                }

                selectedInvoiceId = invoice.first
                amountDue = invoice.second

                amountDueText.text = formatCurrency(amountDue)
                remainingBalanceText.text = formatCurrency(amountDue)

                servicesText.text =
                    "Invoice #${invoice.first}"

                confirmPaymentBtn.isEnabled =
                    amountDue.compareTo(BigDecimal.ZERO) > 0

                confirmPaymentBtn.text = "Record Demo Payment"

                loadInvoiceServices(
                    token,
                    invoice.first
                )

                updateRemainingBalance()
            }

        }.start()
    }

    private fun findOutstandingInvoice(
        responseBody: String,
        requestedId: Int?
    ): Pair<Int, BigDecimal>? {

        val root = JSONObject(responseBody)

        val properties = root.optJSONArray("properties")
            ?: return null

        for (propertyIndex in 0 until properties.length()) {

            val property =
                properties.optJSONObject(propertyIndex)
                    ?: continue

            val invoices =
                property.optJSONArray("outstanding_invoices")
                    ?: continue

            for (invoiceIndex in 0 until invoices.length()) {

                val invoice =
                    invoices.optJSONObject(invoiceIndex)
                        ?: continue

                val invoiceId = invoice.optInt(
                    "invoice_id",
                    -1
                )

                val outstanding = invoice.optDouble(
                    "outstanding_amount",
                    Double.NaN
                )

                if (
                    invoiceId > 0 &&
                    outstanding.isFinite() &&
                    outstanding > 0.0 &&
                    (requestedId == null || requestedId == invoiceId)
                ) {

                    val balance = BigDecimal
                        .valueOf(outstanding)
                        .setScale(2, RoundingMode.HALF_UP)

                    return Pair(invoiceId, balance)
                }
            }
        }

        return null
    }

    private fun loadInvoiceServices(
        accessToken: String,
        invoiceId: Int
    ) {

        Thread {

            val result = ResidentApi.get(
                path = "/api/me/invoices/$invoiceId",
                token = accessToken
            )

            val displayText = if (
                result.statusCode in 200..299
            ) {

                try {

                    val invoice = JSONObject(result.body)
                    val items = invoice.optJSONArray("items")

                    val services = linkedSetOf<String>()

                    if (items != null) {

                        for (i in 0 until items.length()) {

                            val item = items.optJSONObject(i)
                                ?: continue

                            val service = item.optString(
                                "service_type",
                                ""
                            ).lowercase(Locale.ROOT)

                            val label = when (service) {
                                "water" -> "Water"
                                "electricity" -> "Electricity"
                                "sewage" -> "Sewage"
                                "waste" -> "Refuse removal"
                                "rate" -> "Property rates"
                                else -> service
                            }

                            if (label.isNotBlank()) {
                                services.add(label)
                            }
                        }
                    }

                    if (services.isEmpty()) {
                        "Invoice #$invoiceId"
                    } else {
                        "Invoice #$invoiceId\n" +
                                services.joinToString(", ")
                    }

                } catch (exception: Exception) {
                    "Invoice #$invoiceId"
                }

            } else {
                "Invoice #$invoiceId"
            }

            activity?.runOnUiThread {

                if (
                    isAdded &&
                    selectedInvoiceId == invoiceId
                ) {
                    servicesText.text = displayText
                }
            }

        }.start()
    }

    private fun parseMoney(
        text: String
    ): BigDecimal? {

        val cleanedText = text
            .trim()
            .replace("R", "", ignoreCase = true)
            .replace(" ", "")
            .replace(',', '.')

        if (
            !cleanedText.matches(
                Regex("^\\d+(\\.\\d{1,2})?$")
            )
        ) {
            return null
        }

        return try {

            BigDecimal(cleanedText)
                .setScale(2, RoundingMode.UNNECESSARY)

        } catch (exception: ArithmeticException) {

            null

        } catch (exception: NumberFormatException) {

            null
        }
    }

    private fun updateRemainingBalance() {

        val enteredText = amountInput.text
            .toString()
            .trim()

        if (enteredText.isEmpty()) {
            remainingBalanceText.text = formatCurrency(amountDue)
            return
        }

        val paymentAmount = parseMoney(enteredText)
        if (paymentAmount == null){ amountInput.error = "Please enter a valid amount."
            amountInput.requestFocus()
            return}

        val remaining = amountDue
            .subtract(paymentAmount)
            .max(BigDecimal.ZERO)
            .setScale(2, RoundingMode.HALF_UP)

        remainingBalanceText.text = formatCurrency(remaining)
    }

    private fun processDemoPayment() {

        val invoiceId = selectedInvoiceId

        if (
            invoiceId == null ||
            amountDue.compareTo(BigDecimal.ZERO) <= 0
        ) {

            AlertDialog.Builder(requireContext())
                .setTitle("No balance due")
                .setMessage(
                    "There is no available outstanding invoice to pay."
                )
                .setPositiveButton("OK", null)
                .show()

            return
        }

        val enteredText = amountInput.text
            .toString()
            .trim()

        if (enteredText.isEmpty()) {

            amountInput.error = "Please enter an amount."
            amountInput.requestFocus()
            return
        }

        val paymentAmount = parseMoney(enteredText)

        if (paymentAmount == null) {

            amountInput.error = "Please enter a valid amount."
            amountInput.requestFocus()
            return
        }

        if (paymentAmount.compareTo(BigDecimal.ZERO) <= 0) {

            amountInput.error = "Enter an amount greater than zero."
            amountInput.requestFocus()
            return
        }

        if (paymentAmount.compareTo(amountDue) > 0) {

            amountInput.error =
                "You cannot pay more than the outstanding balance."

            amountInput.requestFocus()
            return
        }

        val selectedMethodId =
            paymentMethodGroup.checkedRadioButtonId

        if (selectedMethodId == -1) {

            AlertDialog.Builder(requireContext())
                .setTitle("Select a payment method")
                .setMessage("Please select a demo payment method.")
                .setPositiveButton("OK", null)
                .show()

            return
        }

        val paymentMethod = when (selectedMethodId) {
            R.id.demoCardPayment -> "Demo card payment"
            R.id.demoEft -> "Demo EFT payment"
            else -> "Demo payment"
        }

        AlertDialog.Builder(requireContext())
            .setTitle("Record demo payment?")
            .setMessage(
                "Invoice: #$invoiceId\n" +
                        "Amount: ${formatCurrency(paymentAmount)}\n" +
                        "Selected method: $paymentMethod\n\n" +
                        "This will create a payment record in the " +
                        "development database. It will not charge a " +
                        "card or transfer money. The current API does " +
                        "not save the selected payment method.\n\n" +
                        "Continue?"
            )
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Record Payment") { _, _ ->
                submitPayment(
                    invoiceId,
                    paymentAmount,
                    paymentMethod
                )
            }
            .show()
    }

    private fun submitPayment(
        invoiceId: Int,
        paymentAmount: BigDecimal,
        paymentMethod: String
    ) {

        val token = ResidentSession.accessToken

        if (token.isNullOrBlank()) {

            android.widget.Toast.makeText(
                requireContext(),
                "Please sign in again.",
                android.widget.Toast.LENGTH_LONG
            ).show()

            return
        }

        val jsonBody = JSONObject()
            .put("amount", paymentAmount.toDouble())
            .toString()

        confirmPaymentBtn.isEnabled = false
        confirmPaymentBtn.text = "Recording Payment..."

        Thread {

            val result = ResidentApi.post(
                path = "/api/me/invoices/$invoiceId/payments",
                token = token,
                jsonBody = jsonBody
            )

            val responseJson = try {
                JSONObject(result.body)
            } catch (exception: Exception) {
                null
            }

            activity?.runOnUiThread {

                if (!isAdded) {
                    return@runOnUiThread
                }

                if (result.statusCode !in 200..299) {

                    confirmPaymentBtn.isEnabled = true
                    confirmPaymentBtn.text = "Record Demo Payment"

                    android.widget.Toast.makeText(
                        requireContext(),
                        "Payment record failed " +
                                "(${result.statusCode}): " +
                                apiErrorText(result),
                        android.widget.Toast.LENGTH_LONG
                    ).show()

                    return@runOnUiThread
                }

                val remainingValue =
                    responseJson?.optDouble(
                        "outstanding_balance",
                        Double.NaN
                    ) ?: Double.NaN

                if (!remainingValue.isFinite()) {

                    confirmPaymentBtn.isEnabled = false

                    android.widget.Toast.makeText(
                        requireContext(),
                        "The server accepted the request, " +
                                "but the remaining balance could not " +
                                "be read. Reload this page to refresh it.",
                        android.widget.Toast.LENGTH_LONG
                    ).show()

                    return@runOnUiThread
                }

                amountDue = BigDecimal
                    .valueOf(remainingValue)
                    .setScale(2, RoundingMode.HALF_UP)
                    .max(BigDecimal.ZERO)

                amountDueText.text = formatCurrency(amountDue)

                amountInput.text.clear()
                updateRemainingBalance()

                val invoiceStatus = responseJson?.optString("invoice status","Unpaid")?:"Unpaid"

                val paymentRecord =
                    responseJson?.optJSONObject("payment")

                val paymentId = paymentRecord?.optString(
                    "payment_id",
                    ""
                ).orEmpty()

                val reference = if (paymentId.isNotBlank()) {
                    "Payment #$paymentId"
                } else {
                    "Payment recorded by server"
                }

                if (
                    invoiceStatus == "Paid" ||
                    amountDue.compareTo(BigDecimal.ZERO) == 0
                ) {

                    confirmPaymentBtn.isEnabled = false
                    confirmPaymentBtn.text = "Bill Paid"

                } else {

                    confirmPaymentBtn.isEnabled = true
                    confirmPaymentBtn.text = "Record Demo Payment"
                }

                val receiptMessage = """
                    DEMO PAYMENT RECORD

                    Invoice: #$invoiceId
                    Date: ${paymentDateText.text}
                    Method selected: $paymentMethod
                    Amount recorded: ${formatCurrency(paymentAmount)}
                    Reference: $reference
                    Remaining balance: ${formatCurrency(amountDue)}
                    Invoice status: $invoiceStatus

                    No actual money was transferred.
                    This is a development database record.
                """.trimIndent()
                AlertDialog.Builder(requireContext()).setTitle("Payment record created").setMessage(receiptMessage).setPositiveButton("Done", null) .show()
            }

        }.start()
    }

    private fun apiErrorText(
        result: ApiResponse
    ): String {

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

    private fun formatCurrency(
        amount: BigDecimal
    ): String {

        return String.format(
            Locale("en", "ZA"),
            "R%.2f",
            amount.toDouble()
        )
    }
}
