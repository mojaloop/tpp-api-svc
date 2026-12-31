/*****
 License
 --------------
 Copyright © 2020-2025 Mojaloop Foundation
 The Mojaloop files are made available by the Mojaloop Foundation under the Apache License, Version 2.0 (the "License") and you may not use these files except in compliance with the License. You may obtain a copy of the License at

 http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, the Mojaloop files are distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

 Contributors
 --------------
 This is the official list of the Mojaloop project contributors for this file.
 Names of the original copyright holders (individuals or organizations)
 should be listed with a '*' in the first column. People who have
 contributed from an organization can be listed under the organization
 that actually holds the copyright for their contributions (see the
 Mojaloop Foundation for an example). Those individuals should have
 their names indented and be marked with a '-'. Email address can be added
 optionally within square brackets <email>.

 * Mojaloop Foundation
 - Name Surname <name.surname@mojaloop.io>

 - Devarsh Shah <devarshshah2608@gmail.com>
 - Justin Theodorus <justin.theodorus@gmail.com>
 - Paul Tsai <paultsai.id@gmail.com>

 --------------
 ******/

'use strict'

import { type ResponseToolkit } from '@hapi/hapi'
import { type Context } from 'openapi-backend'
import { forwardTppConsentRequestsError } from '../../../domain/tppConsentRequests'
import { type FspiopHeaders, type TraceableRequest } from '../../../lib/types'

const EventSdk = require('@mojaloop/event-sdk')
const Enum = require('@mojaloop/central-services-shared').Enum
const ErrorHandler = require('@mojaloop/central-services-error-handling')
const Logger = require('@mojaloop/central-services-logger')
const Metrics = require('@mojaloop/central-services-metrics')
const LibUtil = require('../../../lib/util')

/**
 * Operations on /tppConsentRequests/{ID}/error
 */
module.exports = {
  /**
   * summary: ConsentRequestError
   * description: If the DFSP is unable to process the consent request, or another processing error occurs, the error callback PUT /tppConsentRequests/{ID}/error is used.
   * parameters: body, content-length
   * produces: application/json
   * responses: 200, 400, 401, 403, 404, 405, 406, 501, 503
   */
  put: async (_context: Context, request: TraceableRequest, h: ResponseToolkit) => {
    const histTimerEnd = Metrics.getHistogram(
      'tpp_consent_requests_error_put',
      'Put tpp consent request error by Id',
      ['success']
    ).startTimer()
    const span = request.span
    const headers = request.headers as FspiopHeaders
    try {
      const tags = LibUtil.getSpanTags(request, Enum.Events.Event.Type.THIRDPARTY, Enum.Events.Event.Action.PUT)
      span.setTags(tags)
      await span.audit({
        headers: request.headers,
        payload: request.payload
      }, EventSdk.AuditEventAction.start)
      forwardTppConsentRequestsError(headers, headers['fspiop-destination'], Enum.EndPoints.FspEndpointTemplates.TPP_CONSENT_REQUEST_PUT_ERROR, Enum.Http.RestMethods.PUT, request.params['ID'] as string, request.payload, span).catch((err: Error) => {
        // Do nothing with the error - forwardTppConsentRequests takes care of async errors
        request.server.log(['error'], `ERROR - forwardTppConsentRequests: ${LibUtil.getStackOrInspect(err)}`)
      })
      histTimerEnd({ success: true })
      return h.response().code(Enum.Http.ReturnCodes.OK.CODE)
    } catch (err) {
      const fspiopError = ErrorHandler.Factory.reformatFSPIOPError(err)
      Logger.error(fspiopError)
      histTimerEnd({ success: false })
      throw fspiopError
    }
  }
}
