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

 - Paul Tsai <paul@socialcashier.com>
 - Justin Theodorus <justin.theodorus@gmail.com>
 --------------
 ******/
'use strict'

import { Enum } from '@mojaloop/central-services-shared'
import { type SandboxConfig } from './sandboxConfig'

const { Request, HeaderValidation } = require('@mojaloop/central-services-shared').Util

const USER_CONFIG_PATH = '/api/config/user'
const TOOLKIT_NAME = 'ml-testing-toolkit'

export interface RetryOptions {
  attempts: number
  intervalMs: number
}

export const DEFAULT_RETRY: RetryOptions = { attempts: 30, intervalMs: 2000 }

export const messages = {
  registrationFailed: (url: string, attempts: number, reason: string): string =>
    `Could not register ML_TESTING_TOOLKIT_CONFIG.PISP_CALLBACK_ENDPOINT with the testing toolkit at ${url} after ${attempts} attempts: ${reason}`
}

const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

export const registerPispCallbackEndpoint = async (
  sandboxConfig: SandboxConfig | undefined,
  hubName: string,
  retry: RetryOptions = DEFAULT_RETRY
): Promise<void> => {
  if (sandboxConfig?.TEST_MODE !== 'PISP') {
    return
  }

  const url = `${sandboxConfig.ADMIN_ENDPOINT?.replace(/\/+$/, '')}${USER_CONFIG_PATH}`
  const toolkitRequest = (method: string, payload?: Record<string, unknown>) => Request.sendRequest({
    url,
    headers: { [Enum.Http.Headers.FSPIOP.SOURCE]: hubName },
    source: hubName,
    destination: TOOLKIT_NAME,
    method,
    payload,
    hubNameRegex: HeaderValidation.getHubNameRegex(hubName)
  })

  const register = async (): Promise<void> => {
    const current = await toolkitRequest(Enum.Http.RestMethods.GET)
    await toolkitRequest(Enum.Http.RestMethods.PUT, {
      ...current.data.stored,
      CALLBACK_ENDPOINT: sandboxConfig.PISP_CALLBACK_ENDPOINT
    })
  }

  const registerFrom = async (attempt: number): Promise<void> => {
    try {
      await register()
    } catch (error) {
      if (attempt >= retry.attempts) {
        throw new Error(messages.registrationFailed(url, attempt, (error as Error).message), { cause: error })
      }
      await wait(retry.intervalMs)
      await registerFrom(attempt + 1)
    }
  }

  await registerFrom(1)
}
