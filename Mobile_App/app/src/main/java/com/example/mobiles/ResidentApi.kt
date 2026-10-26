
package com.example.mobiles

import java.net.HttpURLConnection
import java.net.URL

data class ApiResponse( val statusCode: Int, val body: String)

object ResidentSession{@Volatile
var accessToken: String? = null}
object ResidentApi{
    private const val BASE_URL ="https://api-billingplatform-dev-4coiylj2n5v6m.azurewebsites.net"
    fun get(path: String, token: String): ApiResponse {

        return request(method = "GET", path = path, token = token)
    }


    fun post(path: String, token: String, jsonBody: String): ApiResponse {
        return request(method = "POST", path = path, token = token, jsonBody = jsonBody)
    }

    fun put(path: String, token: String, jsonBody: String): ApiResponse {
        return request(method = "PUT", path = path, token = token, jsonBody = jsonBody)
    }

    private fun request(method: String, path: String, token: String, jsonBody: String? = null): ApiResponse {
        var connection: HttpURLConnection? = null
        return try {
            val url = URL("$BASE_URL/${path.trimStart('/')}")
            val conn = url.openConnection() as HttpURLConnection
            connection = conn
            conn.requestMethod = method
            conn.connectTimeout = 15000
            conn.readTimeout = 15000
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.setRequestProperty("Accept", "application/json")

if (jsonBody != null) {
    conn.doOutput=true
    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
    conn.outputStream.use { output ->
        output.write(jsonBody.toByteArray(Charsets.UTF_8))
    }
}
val statusCode = conn.responseCode
            val responseStream = if (statusCode in 200..299) {
                conn.getInputStream()
            }else{
                conn.getErrorStream()
            }
            val responseBody = responseStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            ApiResponse(statusCode = statusCode, body = responseBody)

        } catch (exception: Exception) {
            ApiResponse(statusCode = -1, body = exception.message ?: "Network request failed")
        } finally {
            connection?.disconnect()
            }
    }
}








