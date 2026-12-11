import { contextBridge } from 'electron'
import type { HecatonApi } from '../shared/api'

const api: HecatonApi = {}

contextBridge.exposeInMainWorld('hecaton', api)
