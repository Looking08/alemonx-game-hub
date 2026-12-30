import { commandText } from '../game/args.mjs'

export function errorCard(title, message, hint = []) {
  const commands = [...new Set(hint.map(commandText))]
  return {
    type: 'text',
    text: [title, message].filter(Boolean).join('：'),
    ...(commands.length ? { buttons: [commands.slice(0, 2).map(cmd => [cmd.slice(1).split(' ')[0], cmd])] } : {})
  }
}
