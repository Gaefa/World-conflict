import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'

// A release can use committed engine sources even with local work in progress.
const committed = {
  name: 'committed-engine',
  setup(builder) {
    builder.onLoad({filter: /\/(packages|apps)\/.*\.(ts|json)$/}, ({path}) => ({
      contents: execFileSync('git', ['show', 'HEAD:' + relative(process.cwd(), path)]),
      loader: path.endsWith('.ts') ? 'ts' : 'json'
    }))
  }
}
await build({
  entryPoints: ['mini/main.js'], outfile: 'docs/game.js', bundle: true,
  minify: true, target: 'es2020', plugins: process.argv.includes('--committed') ? [committed] : []
})
