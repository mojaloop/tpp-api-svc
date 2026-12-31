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

 - Shashikant Hirugade <shashi.mojaloop@gmail.com>
 - Ernest Tan <ernesttanjianyu@gmail.com>
 - Paul Tsai <paul@socialcashier.com>

 --------------
 ******/
'use strict'

jest.mock('@mojaloop/central-services-logger', () => {
  return {
    info: jest.fn(), // suppress info output
    debug: jest.fn()
  }
})

jest.mock('@mojaloop/central-services-metrics', () => {
  return {
    setup: jest.fn()
  }
})

/* Mock out the Hapi Server */
const mockStart = jest.fn()
jest.mock('@hapi/hapi', () => ({
  Server: jest.fn().mockImplementation(() => ({
    register: jest.fn(),
    ext: jest.fn(),
    route: jest.fn(),
    start: mockStart,
    plugins: {
      openapi: {
        setHost: jest.fn()
      }
    },
    info: {
      host: 'localhost',
      port: 3000
    }
  }))
}))

const mockRegisterPispCallbackEndpoint = jest.fn()
jest.mock('../../src/lib/testingToolkitRegistration', () => ({
  registerPispCallbackEndpoint: (...args: unknown[]) => mockRegisterPispCallbackEndpoint(...args)
}))

const { initialize } = require('../../src/server')
const Config = require('../../src/lib/config')
const Metrics = require('@mojaloop/central-services-metrics')

describe('server', () => {
  afterEach(() => {
    mockStart.mockClear()
    mockRegisterPispCallbackEndpoint.mockClear()
  })

  describe('initialize', () => {
    it('initializes the server', async () => {
      // Arrange
      // Act
      await initialize(3000)

      // Assert
      expect(mockStart).toHaveBeenCalled()
    })

    it('initializes the server when no port is set', async () => {
      // Arrange
      // Act
      await initialize()

      // Assert
      expect(mockStart).toHaveBeenCalled()
    })

    it('registers the PISP callback endpoint with the toolkit', async () => {
      await initialize(3000)

      expect(mockRegisterPispCallbackEndpoint).toHaveBeenCalledWith(Config.ML_TESTING_TOOLKIT_CONFIG, Config.HUB_NAME)
    })

    it('sets up metrics before registering with the toolkit', async () => {
      Metrics.setup.mockClear()

      await initialize(3000)

      const [setupOrder] = Metrics.setup.mock.invocationCallOrder
      const [registrationOrder] = mockRegisterPispCallbackEndpoint.mock.invocationCallOrder

      expect(setupOrder).toBeLessThan(registrationOrder ?? 0)
    })

    it('does not start the server when the registration fails', async () => {
      mockRegisterPispCallbackEndpoint.mockRejectedValueOnce(new Error('toolkit unreachable'))

      await expect(initialize(3000)).rejects.toThrow('toolkit unreachable')
      expect(mockStart).not.toHaveBeenCalled()
    })
  })
})
