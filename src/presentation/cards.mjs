import { HELP_COMMAND } from '../game/brand.mjs'
import { commandText } from '../game/args.mjs'

export function errorCard(title, message, hint) {
  const commands = hint?.map(commandText) || []
  return {
    model: {
      eyebrow: '出错了',
      title,
      subtitle: message,
      accent: '#ff5468',
      theme: 'common',
      icon: 'warn',
      sections: commands.length ? [{ kind: 'chips', chips: commands, hot: true }] : [],
      footer: HELP_COMMAND
    },
    text: [`✗ ${title}：${message}`, commands.join('  ')].filter(Boolean).join('\n')
  }
}
