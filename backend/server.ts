/// <reference path="./src/types/express.d.ts" />

import app from './src/app'
import { readRuntimeConfig } from './src/config/environment'

readRuntimeConfig(process.env)

export default app
