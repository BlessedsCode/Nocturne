(function (root) {
  const host = /^(?:localhost\.?|[\p{L}\p{M}\p{N}_-]+(?:\.[\p{L}\p{M}\p{N}_-]+)+\.?|\[[a-f\d.]*:[a-f\d:.]*\])(?::\d+)?(?:[/?#].*)?$/iu;

  function looksLikeAddress(value) {
    // The URL parser treats these three IDNA separators as dots in host names.
    return host.test(value.replace(/[\u3002\uFF0E\uFF61]/g, '.'));
  }

  if (typeof module === 'object') module.exports = {looksLikeAddress};
  else root.addressInput = {looksLikeAddress};
})(globalThis);
