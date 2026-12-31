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
 --------------
 ******/
'use strict'

import { DEFAULT_RETRY, messages, registerPispCallbackEndpoint } from '../../../src/lib/testingToolkitRegistration'

const { Request } = require('@mojaloop/central-services-shared').Util

const HUB_NAME = 'Hub'
const USER_CONFIG_URL = 'http://mojaloop-testing-toolkit:5050/api/config/user'
const SANDBOX_CONFIG = {
  TEST_MODE: 'PISP' as const,
  PISP_CALLBACK_ENDPOINT: 'http://host.docker.internal:3000',
  ADMIN_ENDPOINT: 'http://mojaloop-testing-toolkit:5050'
}
const NO_RETRY = { attempts: 1, intervalMs: 0 }
const STORED_USER_CONFIG = {
  CALLBACK_ENDPOINT: 'http://localhost:4040',
  FSPID: 'dfspa',
  CALLBACK_RESOURCE_ENDPOINTS: {
    enabled: true,
    endpoints: [{ method: 'put', path: '^/tppAccountsRequest/', endpoint: 'http://tpp-api-svc:4003' }]
  }
}

describe('testingToolkitRegistration', () => {
  let sendRequest: jest.SpyInstance

  beforeEach(() => {
    sendRequest = jest.spyOn(Request, 'sendRequest')
  })

  afterEach(() => {
    sendRequest.mockRestore()
  })

  it.each([
    undefined,
    { TEST_MODE: 'DFSP' as const },
    { TEST_MODE: 'SERVICE' as const }
  ])('sends nothing to the toolkit for %p', async (sandboxConfig) => {
    await registerPispCallbackEndpoint(sandboxConfig, HUB_NAME)

    expect(sendRequest).not.toHaveBeenCalled()
  })

  it('reads the toolkit user config and writes it back with the PISP callback endpoint', async () => {
    sendRequest
      .mockResolvedValueOnce({ data: { runtime: STORED_USER_CONFIG, stored: STORED_USER_CONFIG } })
      .mockResolvedValueOnce({ data: { status: 'OK' } })

    await registerPispCallbackEndpoint(SANDBOX_CONFIG, HUB_NAME)

    expect(sendRequest).toHaveBeenCalledTimes(2)
    expect(sendRequest).toHaveBeenNthCalledWith(1, expect.objectContaining({
      url: USER_CONFIG_URL,
      method: 'GET',
      source: HUB_NAME,
      headers: { 'fspiop-source': HUB_NAME }
    }))
    expect(sendRequest).toHaveBeenNthCalledWith(2, expect.objectContaining({
      url: USER_CONFIG_URL,
      method: 'PUT',
      source: HUB_NAME,
      headers: { 'fspiop-source': HUB_NAME },
      payload: { ...STORED_USER_CONFIG, CALLBACK_ENDPOINT: 'http://host.docker.internal:3000' }
    }))
  })

  it('names the toolkit URL when the toolkit cannot be reached', async () => {
    sendRequest.mockRejectedValueOnce(new Error('connect ECONNREFUSED'))

    await expect(registerPispCallbackEndpoint(SANDBOX_CONFIG, HUB_NAME, NO_RETRY))
      .rejects.toThrow(messages.registrationFailed(USER_CONFIG_URL, 1, 'connect ECONNREFUSED'))
  })

  it('accepts an admin endpoint with a trailing slash', async () => {
    sendRequest
      .mockResolvedValueOnce({ data: { stored: STORED_USER_CONFIG } })
      .mockResolvedValueOnce({ data: { status: 'OK' } })

    await registerPispCallbackEndpoint({ ...SANDBOX_CONFIG, ADMIN_ENDPOINT: `${SANDBOX_CONFIG.ADMIN_ENDPOINT}/` }, HUB_NAME)

    expect(sendRequest).toHaveBeenNthCalledWith(1, expect.objectContaining({ url: USER_CONFIG_URL }))
    expect(sendRequest).toHaveBeenNthCalledWith(2, expect.objectContaining({ url: USER_CONFIG_URL }))
  })

  it('fails when the toolkit rejects the updated user config', async () => {
    sendRequest
      .mockResolvedValueOnce({ data: { runtime: STORED_USER_CONFIG, stored: STORED_USER_CONFIG } })
      .mockRejectedValueOnce(new Error('Request failed with status code 422'))

    await expect(registerPispCallbackEndpoint(SANDBOX_CONFIG, HUB_NAME, NO_RETRY))
      .rejects.toThrow(messages.registrationFailed(USER_CONFIG_URL, 1, 'Request failed with status code 422'))
  })

  it('registers once the toolkit answers after an earlier attempt fails', async () => {
    sendRequest
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED'))
      .mockResolvedValueOnce({ data: { stored: STORED_USER_CONFIG } })
      .mockResolvedValueOnce({ data: { status: 'OK' } })

    await registerPispCallbackEndpoint(SANDBOX_CONFIG, HUB_NAME, { attempts: 3, intervalMs: 0 })

    expect(sendRequest).toHaveBeenCalledTimes(3)
    expect(sendRequest).toHaveBeenLastCalledWith(expect.objectContaining({
      method: 'PUT',
      payload: { ...STORED_USER_CONFIG, CALLBACK_ENDPOINT: 'http://host.docker.internal:3000' }
    }))
  })

  it('gives up after the last attempt', async () => {
    sendRequest.mockRejectedValue(new Error('connect ECONNREFUSED'))

    await expect(registerPispCallbackEndpoint(SANDBOX_CONFIG, HUB_NAME, { attempts: 3, intervalMs: 0 }))
      .rejects.toThrow(messages.registrationFailed(USER_CONFIG_URL, 3, 'connect ECONNREFUSED'))
    expect(sendRequest).toHaveBeenCalledTimes(3)
  })

  it('retries every 2 seconds for up to 60 seconds by default', async () => {
    jest.useFakeTimers()
    try {
      sendRequest
        .mockRejectedValueOnce(new Error('connect ECONNREFUSED'))
        .mockResolvedValueOnce({ data: { stored: STORED_USER_CONFIG } })
        .mockResolvedValueOnce({ data: { status: 'OK' } })

      const registration = registerPispCallbackEndpoint(SANDBOX_CONFIG, HUB_NAME)

      await jest.advanceTimersByTimeAsync(1999)
      expect(sendRequest).toHaveBeenCalledTimes(1)

      await jest.advanceTimersByTimeAsync(1)
      await registration
      expect(sendRequest).toHaveBeenCalledTimes(3)
      expect(DEFAULT_RETRY.attempts * DEFAULT_RETRY.intervalMs).toBe(60000)
    } finally {
      jest.useRealTimers()
    }
  })
})
