import {readFileSync} from 'node:fs';

// Preserve shared bindings and CSS cascade order without a build step.
const localeScripts = ['locales/en.js','locales/ru.js','locales/es.js','locales/patterns.js','locales/index.js'];
const scripts = [
  ...localeScripts,
  'theme.js',
  'app.js',
  'shell.js',
  'pages/overview.js',
  'actions.js',
  'global-search.js',
  'pages/questions.js',
  'pages/website-diagnostics.js',
  'pages/creation.js',
  'pages/web-monitor.js',
  'pages/answers.js',
  'pages/publications.js',
  'pages/mediasync.js',
  'pages/markdown-import.js',
  'pages/manual-publishing.js',
  'pages/source-analysis.js',
  'pages/results.js',
  'pages/settings.js',
  'navigation.js',
  'pages/sampling-detail.js',
  'pages/content.js',
  'pages/writing.js',
  'pages/operations.js'
];
const styles = [
  'style.css',
  'styles/tables.css',
  'styles/overview.css',
  'styles/questions.css',
  'styles/website-diagnostics.css',
  'styles/forms.css',
  'styles/dialogs.css',
  'styles/writing.css',
  'styles/monitor.css',
  'styles/tasks.css',
  'styles/content.css',
  'styles/manual-publishing.css',
  'styles/publishing.css',
  'styles/operations.css',
  'styles/responsive.css'
];

function combine(files, separator) {
  return files.map(file => readFileSync(new URL('./public/' + file, import.meta.url), 'utf8')).join(separator);
}

export const appScript = combine(scripts, '\n;\n');
export const appStyles = combine(styles, '\n');

export const localeScript = combine(localeScripts, '\n;\n');
export const evidencePrelude = localeScript + '\n;\n' + combine(['theme.js'], '');
