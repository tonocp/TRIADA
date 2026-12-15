module.exports = {
  singleQuote: true,
  arrowParens: 'always',
  printWidth: 100,
  eslintRules: {
    'max-len': ['error', { code: 100, ignoreComments: true, ignorePattern: '^import .*' }],
    'prettier/prettier': 'error',
  },
};
