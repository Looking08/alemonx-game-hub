import { defineChildren } from 'alemonjs'
import { lifecycle } from './app/lifecycle'
import { gameHubExpose } from './expose/index.mjs'
import response from './router'

export default defineChildren({
  register() {
    return { response, expose: gameHubExpose }
  },
  ...lifecycle
})
