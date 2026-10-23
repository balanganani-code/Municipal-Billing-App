
package com.example.mobiles

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.fragment.app.Fragment
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

class HomeFragment : Fragment() {

    private data class HomeData(
        val greeting: String,
        val accountId: String,
        val propertyAddress: String,
        val currentBalance: Double,
        val dueDate: String,
        val recentInvoiceLabel: String,
        val recentInvoiceAmount: String,
        val recentPaymentLabel: String,
        val recentPaymentAmount: String,
        val recentQueryLabel: String,
        val recentQueryStatus: String
    )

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
                openPage(PaymentFragment())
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

        loadResidentData(view)
    }

    private fun loadResidentData(root: View) {
        val token = ResidentSession.accessToken

        if (token.isNullOrBlank()) {
            showError(root, "Please sign in again to load your account.")
            return
        }

        Thread {
            try {
                val data = fetchHomeData(token)

                activity?.runOnUiThread {
                    if (!isAdded || this@HomeFragment.view !== root) {
                        return@runOnUiThread
                    }

                    displayHomeData(root, data)
                }

            } catch (exception: Exception) {
                activity?.runOnUiThread {
                    if (!isAdded || this@HomeFragment.view !== root) {
                        return@runOnUiThread
                    }

                    showError(
                        root,
                        exception.message ?: "Could not load your account."
                    )
                }
            }
        }.start()
    }

    private fun fetchHomeData(token: String): HomeData {
        val summaryResponse = ResidentApi.get(
            path = "/api/me/summary",
            token = token
        )

        checkResponse(summaryResponse, "Could not load your account")

        val summary = JSONObject(summaryResponse.body)

        val customerName = summary.optString(
            "customer_name",
            "Resident"
        ).ifBlank { "Resident" }

        val accountId = summary.optString(
            "account_id",
            "Not available"
        )

        val propertyArray = summary.optJSONArray("properties")
            ?: JSONArray()

        val property = propertyArray.optJSONObject(0)

        val propertyId = property?.optInt("property_id", -1) ?: -1

        val address = if (property == null) {
            "No property assigned to this account"
        } else {
            listOf(
                property.optString("street_address", ""),
                property.optString("suburb", ""),
                property.optString("city", ""),
                property.optString("postal_code", "")
            )
                .filter {
                    it.isNotBlank() && it != "null"
                }
                .joinToString(", ")
                .ifBlank {
                    "Address unavailable"
                }
        }

        val outstandingInvoices = if (property != null) {
            jsonObjects(
                property.optJSONArray("outstanding_invoices")
                    ?: JSONArray()
            )
        } else {
            emptyList()
        }

        val currentBalance = outstandingInvoices.sumOf {
            it.optDouble("outstanding_amount", 0.0)
        }

        val nextDueInvoice = outstandingInvoices
            .minByOrNull {
                it.optString("due_date", "9999-12-31")
            }

        val dueDate = if (nextDueInvoice != null) {
            "Due Date: ${formatDate(nextDueInvoice.optString("due_date", ""))}"
        } else {
            "Due Date: No outstanding bills"
        }

        val invoicesResponse = ResidentApi.get(
            path = "/api/me/invoices",
            token = token
        )

        checkResponse(invoicesResponse, "Could not load recent invoices")

        val allInvoices = jsonObjects(
            JSONObject(invoicesResponse.body)
                .optJSONArray("invoices") ?: JSONArray()
        )

        val propertyInvoices = allInvoices
            .filter {
                propertyId >= 0 &&
                        it.optInt("property_id", -1) == propertyId
            }
            .sortedByDescending {
                it.optString("generated_date", "")
            }

        val latestInvoice = propertyInvoices.firstOrNull()

        val recentInvoiceLabel: String
        val recentInvoiceAmount: String

        if (latestInvoice != null) {
            recentInvoiceLabel =
                "Invoice #${latestInvoice.optInt("invoice_id")}"

            recentInvoiceAmount = formatMoney(
                latestInvoice.optDouble("amount", 0.0)
            )
        } else {
            recentInvoiceLabel = "No invoices yet"
            recentInvoiceAmount = "R0.00"
        }

        val propertyInvoiceIds = propertyInvoices
            .map {
                it.optInt("invoice_id", -1)
            }
            .filter {
                it >= 0
            }
            .toSet()

        val paymentsResponse = ResidentApi.get(
            path = "/api/me/payments",
            token = token
        )

        checkResponse(paymentsResponse, "Could not load recent payments")

        val payments = jsonObjects(
            JSONObject(paymentsResponse.body)
                .optJSONArray("payments") ?: JSONArray()
        )

        val latestPayment = payments
            .filter {
                it.optInt("invoice_id", -1) in propertyInvoiceIds
            }
            .maxByOrNull {
                it.optString("date_paid", "")
            }

        val recentPaymentLabel: String
        val recentPaymentAmount: String

        if (latestPayment != null) {
            recentPaymentLabel =
                "Payment • ${formatDate(latestPayment.optString("date_paid", ""))}"

            recentPaymentAmount = formatMoney(
                latestPayment.optDouble("amount", 0.0)
            )
        } else {
            recentPaymentLabel = "No payments recorded"
            recentPaymentAmount = "R0.00"
        }

        val queriesResponse = ResidentApi.get(
            path = "/api/me/queries",
            token = token
        )

        checkResponse(queriesResponse, "Could not load recent queries")

        val queries = jsonObjects(
            JSONObject(queriesResponse.body)
                .optJSONArray("queries") ?: JSONArray()
        )

        val latestQuery = queries.maxByOrNull {
            it.optString("created_date", "")
        }

        val recentQueryLabel: String
        val recentQueryStatus: String

        if (latestQuery != null) {
            recentQueryLabel =
                latestQuery.optString("category", "Recent query")

            recentQueryStatus =
                latestQuery.optString("status", "Status unavailable")
        } else {
            recentQueryLabel = "No queries submitted"
            recentQueryStatus = "—"
        }

        return HomeData(
            greeting = "Welcome, $customerName",
            accountId = accountId,
            propertyAddress = address,
            currentBalance = currentBalance,
            dueDate = dueDate,
            recentInvoiceLabel = recentInvoiceLabel,
            recentInvoiceAmount = recentInvoiceAmount,
            recentPaymentLabel = recentPaymentLabel,
            recentPaymentAmount = recentPaymentAmount,
            recentQueryLabel = recentQueryLabel,
            recentQueryStatus = recentQueryStatus
        )
    }

    private fun displayHomeData(
        root: View,
        data: HomeData
    ) {
        root.findViewById<TextView>(R.id.greetingCard).text =
            data.greeting

        root.findViewById<TextView>(R.id.accountIdValue).text =
            data.accountId

        root.findViewById<TextView>(R.id.propertyAddressValue).text =
            data.propertyAddress

        root.findViewById<TextView>(R.id.currentBalanceAmount).text =
            formatMoney(data.currentBalance)

        root.findViewById<TextView>(R.id.dueDate).text =
            data.dueDate

        root.findViewById<TextView>(R.id.recentInvoiceLabel).text =
            data.recentInvoiceLabel

        root.findViewById<TextView>(R.id.recentInvoiceAmount).text =
            data.recentInvoiceAmount

        root.findViewById<TextView>(R.id.recentPaymentLabel).text =
            data.recentPaymentLabel

        root.findViewById<TextView>(R.id.recentPaymentAmount).text =
            data.recentPaymentAmount

        root.findViewById<TextView>(R.id.recentQueryLable).text =
            data.recentQueryLabel

        root.findViewById<TextView>(R.id.recentQueryStatus).text =
            data.recentQueryStatus
    }

    private fun showError(
        root: View,
        message: String
    ) {
        root.findViewById<TextView>(R.id.greetingCard).text =
            "Account details unavailable"

        root.findViewById<TextView>(R.id.accountIdValue).text =
            "Unavailable"

        root.findViewById<TextView>(R.id.propertyAddressValue).text =
            message

        root.findViewById<TextView>(R.id.currentBalanceAmount).text =
            "—"

        root.findViewById<TextView>(R.id.dueDate).text =
            "Due Date: Unavailable"

        root.findViewById<TextView>(R.id.recentInvoiceLabel).text =
            "Invoices unavailable"

        root.findViewById<TextView>(R.id.recentInvoiceAmount).text =
            "—"

        root.findViewById<TextView>(R.id.recentPaymentLabel).text =
            "Payments unavailable"

        root.findViewById<TextView>(R.id.recentPaymentAmount).text =
            "—"

        root.findViewById<TextView>(R.id.recentQueryLable).text =
            "Queries unavailable"

        root.findViewById<TextView>(R.id.recentQueryStatus).text =
            "—"
    }

    private fun checkResponse(
        response: ApiResponse,
        action: String
    ) {
        if (response.statusCode !in 200..299) {
            val detail = try {
                JSONObject(response.body).optString("detail", "")
            } catch (exception: Exception) {
                ""
            }

            val message = when (response.statusCode) {
                -1 -> "Network request failed. Check your connection."
                401 -> "Please sign in again."
                403 -> "Your account does not have permission."
                else -> detail.ifBlank {
                    "Server error ${response.statusCode}"
                }
            }

            throw IllegalStateException("$action. $message")
        }
    }

    private fun jsonObjects(array: JSONArray): List<JSONObject> {
        val result = mutableListOf<JSONObject>()

        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index)

            if (item != null) {
                result.add(item)
            }
        }

        return result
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
            LocalDate.parse(value.take(10)).format(
                DateTimeFormatter.ofPattern(
                    "d MMMM yyyy",
                    Locale.ENGLISH
                )
            )
        } catch (exception: Exception) {
            value
        }
    }

    private fun openPage(fragment: Fragment) {
        parentFragmentManager.beginTransaction()
            .replace(R.id.container, fragment)
            .addToBackStack(null)
            .commit()
    }
}
