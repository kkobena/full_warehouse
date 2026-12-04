package com.kobe.warehouse.sales.data.repository

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.google.gson.annotations.SerializedName
import com.kobe.warehouse.sales.data.api.SalesApiService
import com.kobe.warehouse.sales.data.api.UpdateTiersPayantTauxRequest
import com.kobe.warehouse.sales.data.model.ClientTiersPayant
import com.kobe.warehouse.sales.data.model.Sale
import com.kobe.warehouse.sales.data.model.SaleId
import com.kobe.warehouse.sales.data.model.UpdateSaleInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * API Error Response model
 * Matches backend error format (RFC 7807 Problem Detail)
 */
data class ApiErrorResponse(
    @SerializedName("detail")
    val detail: String? = null,

    @SerializedName("errorKey")
    val errorKey: String? = null,

    @SerializedName("instance")
    val instance: String? = null,

    @SerializedName("message")
    val message: String? = null,

    @SerializedName("status")
    val status: Int? = null,

    @SerializedName("title")
    val title: String? = null,

    @SerializedName("payload")
    val payload: JsonObject? = null
)

/**
 * Exception with errorKey from backend API error responses
 * Allows callers to distinguish between different error types (e.g., 'stock', 'stockChInsufisant')
 * For plafond errors (customerInsuranceCreditLimit), saleId carries the sale reference for reload.
 */
class SalesApiException(
    message: String,
    val errorKey: String? = null,
    val saleId: SaleId? = null
) : Exception(message)

/**
 * Sales Repository
 * Handles sales-related business logic and API calls
 *
 * Note: Backend uses single-step finalization.
 * Products and payments are included in the Sale object and sent together.
 */
class SalesRepository(
    private val salesApiService: SalesApiService
) {
    private val gson = Gson()

    /**
     * get liste des vente simplifiées
     * A utiliser pour les ventes simplifiées
     */
    suspend fun getListVenteSimplifiees(search: String? = null): Result<List<Sale>> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.getListVenteSimplifiees(search)
                if (response.isSuccessful && response.body() != null) {
                    Result.success(response.body()!!)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Get list of preventes (ventes mises en attente / depuis le menu prevente)
     */
    suspend fun getPreventes(search: String? = null, userId: Int? = null): Result<List<Sale>> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.getPreventes(search, userId = userId)
                if (response.isSuccessful && response.body() != null) {
                    Result.success(response.body()!!)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

  /**
   * Get list  des ventes en cours (menu vente en cours)
   */
  suspend fun getVenteEncours(search: String? = null, userId: Int? = null): Result<List<Sale>> {
    return withContext(Dispatchers.IO) {
      try {
        val response = salesApiService.getVenteEncours(search, userId = userId)
        if (response.isSuccessful && response.body() != null) {
          Result.success(response.body()!!)
        } else {
          val errorMessage = parseErrorResponse(response.errorBody()?.string())
          Result.failure(Exception(errorMessage))
        }
      } catch (e: Exception) {
        Result.failure(e)
      }
    }
  }

    /**
     * Get sale by ID
     */
    suspend fun getSaleById(id: Long, date: String): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.getSaleById(id, date)
                if (response.isSuccessful && response.body() != null) {
                    Result.success(response.body()!!)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Create and finalize cash sale (single-step)
     * Sale object must include:
     * - salesLines (products)
     * - payments
     * - customer info
     * Backend handles everything in one transaction
     */
    suspend fun createCashSale(sale: Sale): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {


                // Log the full JSON being sent
                val saleJson = gson.toJson(sale)
                android.util.Log.d("SalesRepository", "Full Sale JSON: $saleJson")

                val response = salesApiService.createCashSale(sale)
                android.util.Log.d("SalesRepository", "Response code: ${response.code()}")

                if (response.isSuccessful && response.body() != null) {

                    Result.success(response.body()!!)
                } else {
                    // Parse error body to get meaningful error message
                    val errorBody = response.errorBody()?.string()
                    android.util.Log.e("SalesRepository", "ERROR Response: $errorBody")
                    val errorMessage = parseErrorResponse(errorBody)
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                android.util.Log.e("SalesRepository", "EXCEPTION: ${e.message}", e)
                Result.failure(e)
            }
        }
    }

    /**
     * Delete ongoing sale
     */
    suspend fun deleteSale(id: Long, date: String): Result<Unit> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.deleteSale(id, date)
                if (response.isSuccessful) {
                    Result.success(Unit)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Put cash sale on hold (save as prevente)
     * Saves current sale state without finalizing payment
     */
    suspend fun putCashSaleOnHold(sale: Sale): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.putCashSaleOnHold(sale)
                if (response.isSuccessful && response.body() != null) {
                    Result.success(response.body()!!)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }


    /**
     * Put assurance sale on hold (save as prevente)
     * Saves current insurance sale state without finalizing
     */
    suspend fun putAssuranceSaleOnHold(sale: Sale): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.putAssuranceSaleOnHold(sale)
                if (response.isSuccessful && response.body() != null) {
                    Result.success(response.body()!!)
                } else {
                    Result.failure(parseErrorResponseWithKey(response.errorBody()?.string()))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }





    /**
     * Applique une remise à la vente (comptant, assurance ou carnet).
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun addDiscountToSale(updateSaleInfo: UpdateSaleInfo, vente: SaleId, saleType: String = "COMPTANT"): Result<Sale> =
        venteRelue {
            when (saleType) {
                "ASSURANCE" -> salesApiService.addDiscountToAssuranceSale(updateSaleInfo, vente.id, vente.saleDate)
                "CARNET" -> salesApiService.addDiscountToCarnetSale(updateSaleInfo, vente.id, vente.saleDate)
                else -> salesApiService.addDiscountToCashSale(updateSaleInfo, vente.id, vente.saleDate)
            }
        }

    /**
     * Retire la remise d'une vente comptant.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun removeDiscountFromSale(vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.removeDiscountFromCashSale(vente.id, vente.saleDate, vente.id, vente.saleDate) }

    /**
     * Change la quantité demandée d'une ligne ; route assurance pour ASSURANCE et CARNET.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun updateItemQuantity(saleLine: com.kobe.warehouse.sales.data.model.SaleLine, vente: SaleId, natureVente: String = "COMPTANT"): Result<Sale> =
        venteRelue {
            when (natureVente) {
                "ASSURANCE", "CARNET" -> salesApiService.updateItemQuantityAssurance(saleLine, vente.id, vente.saleDate)
                else -> salesApiService.updateItemQuantityComptant(saleLine, vente.id, vente.saleDate)
            }
        }

    /**
     * Change le prix d'une ligne (autorisation requise).
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun updateItemPrice(saleLine: com.kobe.warehouse.sales.data.model.SaleLine, vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.updateItemPrice(saleLine, vente.id, vente.saleDate) }

    /**
     * Supprime une ligne (identifiant de ligne et date de la vente).
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun deleteItem(saleLineId: Long, vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.deleteItem(saleLineId, vente.saleDate, vente.id, vente.saleDate) }

    /**
     * Create new COMPTANT sale with first product line
     * @param sale Sale object with salesLines containing first product
     */
    suspend fun createComptantSale(
        sale: Sale
    ): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {


                val response = salesApiService.createComptantSale(sale)
                android.util.Log.d("SalesRepository", "Response code: ${response.code()}")

                if (response.isSuccessful && response.body() != null) {
                    android.util.Log.d("SalesRepository", "SUCCESS: Comptant sale created")
                    Result.success(response.body()!!)
                } else {
                    val errorBody = response.errorBody()?.string()
                    android.util.Log.e("SalesRepository", "ERROR: $errorBody")
                    Result.failure(parseErrorResponseWithKey(errorBody))
                }
            } catch (e: Exception) {
                android.util.Log.e("SalesRepository", "EXCEPTION: ${e.message}", e)
                Result.failure(e)
            }
        }
    }

    /**
     * Ajoute une ligne à une vente comptant existante.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun addItemToComptantSale(saleLine: com.kobe.warehouse.sales.data.model.SaleLine, vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.addItemToComptantSale(saleLine, vente.id, vente.saleDate) }

    /**
     * Create new ASSURANCE/CARNET sale (VO) with first product line
     * @param sale Sale object with customer, tiers payants, and first product line
     */
    suspend fun createVOSale(
        sale: Sale
    ): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.createVOSale(sale)
                if (response.isSuccessful && response.body() != null) {
                    Result.success(response.body()!!)
                } else {
                    Result.failure(parseErrorResponseWithKey(response.errorBody()?.string()))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Ajoute une ligne à une vente assurance ou carnet existante.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun addItemToVOSale(saleLine: com.kobe.warehouse.sales.data.model.SaleLine, vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.addItemToVOSale(saleLine, vente.id, vente.saleDate) }

    /**
     * Finalize COMPTANT sale with payments
     * Completes cash sale and records payments
     * Backend verifies cash register is open and updates stock
     *
     * @param sale Sale object with payments list populated
     * @return Finalized sale with updated amounts and status
     */
    suspend fun finalizeComptantSale(sale: Sale): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {


                // Log the full JSON being sent
                val saleJson = gson.toJson(sale)
                android.util.Log.d("SalesRepository", "Full Sale JSON: $saleJson")

                val response = salesApiService.finalizeComptantSale(sale)
                android.util.Log.d("SalesRepository", "Response code: ${response.code()}")

                if (response.isSuccessful && response.body() != null) {
                    android.util.Log.d("SalesRepository", "SUCCESS: Comptant sale finalized")
                    Result.success(response.body()!!)
                } else {
                    val errorBody = response.errorBody()?.string()
                    android.util.Log.e("SalesRepository", "ERROR Response: $errorBody")
                    val errorMessage = parseErrorResponse(errorBody)
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                android.util.Log.e("SalesRepository", "EXCEPTION: ${e.message}", e)
                Result.failure(e)
            }
        }
    }

    /**
     * Finalize ASSURANCE/CARNET sale (VO) with payments
     * Completes insurance/credit sale with tiers payants and payments
     * Backend calculates partAssure, partTiersPayant and verifies plafonds
     *
     * Validations performed by backend:
     * - Customer selected
     * - Tiers payants configured (1-3)
     * - Numéros de bon entered (unless sansBon = true)
     * - Plafond client not exceeded
     *
     * @param sale Sale object with payments, tiersPayants, and numéros de bon
     * @return Finalized sale with partAssure and partTiersPayant calculated
     */
    suspend fun finalizeVOSale(sale: Sale): Result<Sale> {
        return withContext(Dispatchers.IO) {
            try {


                // Log the full JSON being sent
                val saleJson = gson.toJson(sale)
                android.util.Log.d("SalesRepository", "Full Sale JSON: $saleJson")

                val response = salesApiService.finalizeVOSale(sale)
                android.util.Log.d("SalesRepository", "Response code: ${response.code()}")

                if (response.isSuccessful && response.body() != null) {
                    android.util.Log.d("SalesRepository", "SUCCESS: VO sale finalized")
                    Result.success(response.body()!!)
                } else {
                    val errorBody = response.errorBody()?.string()
                    android.util.Log.e("SalesRepository", "ERROR Response: $errorBody")
                    Result.failure(parseErrorResponseWithKey(errorBody))
                }
            } catch (e: Exception) {
                android.util.Log.e("SalesRepository", "EXCEPTION: ${e.message}", e)
                Result.failure(e)
            }
        }
    }

    /**
     * Activate/Resume a prevente (change status from PENDING to PROCESSING)
     * @param saleId Sale ID
     * @param saleDate Sale date (yyyy-MM-dd)
     */
    suspend fun activatePrevente(saleId: Long, saleDate: String): Result<Unit> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.activatePrevente(saleId, saleDate)
                if (response.isSuccessful) {
                    Result.success(Unit)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Transform COMPTANT prevente to vente en cours
     * @param saleId SaleId (id + saleDate)
     */
    suspend fun transformComptantPrevente(saleId: SaleId): Result<SaleId> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.transformComptantPrevente(saleId)
                if (response.isSuccessful) {
                    Result.success(response.body()!!)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Transform ASSURANCE/CARNET prevente to vente en cours
     * @param saleId SaleId (id + saleDate)
     */
    suspend fun transformAssurancePrevente(saleId: SaleId): Result<SaleId> {
        return withContext(Dispatchers.IO) {
            try {
                val response = salesApiService.transformAssurancePrevente(saleId)
                if (response.isSuccessful) {
                    Result.success(response.body()!!)
                } else {
                    val errorMessage = parseErrorResponse(response.errorBody()?.string())
                    Result.failure(Exception(errorMessage))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    /**
     * Retire la remise d'une vente assurance ou carnet.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun removeDiscountFromAssuranceSale(vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.removeDiscountFromAssuranceSale(vente.id, vente.saleDate, vente.id, vente.saleDate) }

    /**
     * Pose l'ayant droit d'une vente assurance.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun addAyantDroitToSale(updateSaleInfo: UpdateSaleInfo, vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.addAyantDroit(updateSaleInfo, vente.id, vente.saleDate) }

    /**
     * Ajoute un tiers payant complémentaire à une vente assurance.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun addTiersPayantToSale(vente: SaleId, clientTiersPayant: ClientTiersPayant): Result<Sale> =
        venteRelue { salesApiService.addTiersPayantToSale(vente.id, vente.saleDate, clientTiersPayant, vente.id, vente.saleDate) }

    /**
     * Change le taux de couverture d'un tiers payant de la vente.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun updateTiersPayantTaux(saleId: SaleId, clientTiersPayantId: Int, taux: Int): Result<Sale> =
        venteRelue {
            salesApiService.updateTiersPayantTaux(
                UpdateTiersPayantTauxRequest(saleId, clientTiersPayantId, taux), saleId.id, saleId.saleDate
            )
        }

    /**
     * Retire un tiers payant d'une vente assurance.
     * Renvoie la vente recalculée par le serveur (`venteId` / `venteDate`, lot 5) : plus de relecture.
     */
    suspend fun removeTiersPayantFromSale(tiersPayantId: Long, vente: SaleId): Result<Sale> =
        venteRelue { salesApiService.removeTiersPayantFromSale(tiersPayantId, vente.id, vente.saleDate, vente.id, vente.saleDate) }

    /**
     * Exécute une opération dont la réponse est la vente recalculée (variantes serveur
     * « …PuisRelire », choisies par `venteId` / `venteDate`). Les erreurs gardent leur clé
     * (`stock`, plafond…) : l'écran en dépend.
     */
    private suspend fun venteRelue(appel: suspend () -> retrofit2.Response<Sale>): Result<Sale> =
        withContext(Dispatchers.IO) {
            try {
                val response = appel()
                val vente = response.body()
                if (response.isSuccessful && vente != null) {
                    Result.success(vente)
                } else {
                    Result.failure(parseErrorResponseWithKey(response.errorBody()?.string()))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    /**
     * Parse backend error response
     * Extracts the user-friendly error message from backend error body
     */
    private fun parseErrorResponse(errorBody: String?): String {
        return parseErrorResponseWithKey(errorBody).message ?: "Erreur inconnue"
    }

    /**
     * Parse backend error response and return a SalesApiException with errorKey preserved
     * Allows callers to distinguish between different error types (e.g., 'stock', 'stockChInsufisant')
     * For plafond errors, extracts saleId from payload to allow sale reload
     */
    private fun parseErrorResponseWithKey(errorBody: String?): SalesApiException {
        if (errorBody.isNullOrEmpty()) {
            return SalesApiException("Erreur inconnue")
        }

        return try {
            val errorResponse = gson.fromJson(errorBody, ApiErrorResponse::class.java)

            // Priority: detail > message > title
            val message = when {
                !errorResponse.detail.isNullOrEmpty() -> errorResponse.detail
                !errorResponse.message.isNullOrEmpty() -> errorResponse.message
                !errorResponse.title.isNullOrEmpty() -> errorResponse.title
                else -> "Erreur lors de la création de la vente"
            }

            // Extract saleId from payload for plafond errors (sale is saved despite 400)
            val saleId = if (errorResponse.errorKey == "customerInsuranceCreditLimit" && errorResponse.payload != null) {
                try {
                    val payloadSaleId = errorResponse.payload.getAsJsonObject("saleId")
                    if (payloadSaleId != null) {
                        SaleId(
                            id = payloadSaleId.get("id")?.asLong ?: 0L,
                            saleDate = payloadSaleId.get("saleDate")?.asString ?: ""
                        )
                    } else null
                } catch (e: Exception) {
                    null
                }
            } else null

            SalesApiException(message, errorResponse.errorKey, saleId)
        } catch (e: Exception) {
            SalesApiException("Erreur lors de la création de la vente")
        }
    }
}
