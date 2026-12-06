const byoRules = {
  'byo/no-direct-location-hash': [
    'error',
    {
      selector:
        'MemberExpression[property.name="hash"]:matches([object.name="location"], [object.object.name=/^(window|globalThis)$/][object.property.name="location"])',
      message:
        'Use useHashParameters() or patchHash() instead of location.hash',
    },
  ],

  'byo/no-inline-style': [
    'error',
    {
      selector:
        'JSXAttribute[name.name="style"] > JSXExpressionContainer > ObjectExpression > Property:matches([value.type="Literal"], [value.type="TemplateLiteral"][value.expressions.length=0], [value.type="UnaryExpression"][value.argument.type="Literal"])',
      message:
        'Move static styles to a CSS module; `style` is only for values computed at runtime',
    },
  ],

  'byo/no-response-ok': [
    'error',
    {
      selector: 'MemberExpression[object.name="response"][property.name="ok"]',
      message: 'Use fetchOk() from source/lib/fetchOk.ts instead',
    },
  ],

  'byo/no-template-class-name': [
    'error',
    {
      selector:
        'JSXAttribute[name.name="className"] > JSXExpressionContainer > TemplateLiteral',
      message: 'Use cn() from source/lib/dom.ts instead of a template literal',
    },
  ],

  'byo/no-console-error': [
    'error',
    {
      selector:
        'MemberExpression[object.name="console"][property.name="error"]',
      message:
        "Use a proper error handling mechanism instead of console.error; throw new Error('Additional info', {cause: error}) if that's the intent, or reportError(error)",
    },
  ],
};

export default byoRules;
