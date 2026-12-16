const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolveAddress}=require('../src/main/navigation');
test('addresses, search and internal home',()=>{
 assert.equal(resolveAddress('example.com'),'https://example.com/');
 assert.equal(resolveAddress('https://example.com/a'),'https://example.com/a');
 assert.equal(resolveAddress('nocturne://home'),null);
 assert.equal(resolveAddress('dark art'),'https://www.google.com/search?q=dark%20art');
});
test('rejects privileged schemes',()=>{
 for(const url of ['file:///C:/Windows','javascript:alert(1)','data:text/html,hello'])assert.throws(()=>resolveAddress(url));
});
test('bare IDNs, IPv6 literals and fully qualified hostnames navigate directly',()=>{
 assert.equal(resolveAddress('пример.рф/вход'),'https://xn--e1afmkfd.xn--p1ai/%D0%B2%D1%85%D0%BE%D0%B4');
 assert.equal(resolveAddress('[::1]:8080/status'),'https://[::1]:8080/status');
 assert.equal(resolveAddress('example.com.'),'https://example.com./');
 assert.equal(resolveAddress('localhost:8080'),'https://localhost:8080/');
 assert.equal(resolveAddress('http://localhost:8080'),'http://localhost:8080/');
 assert.throws(()=>resolveAddress('localhost:99999'),/Invalid URL/);
 assert.equal(resolveAddress('12345'),'https://www.google.com/search?q=12345');
 assert.equal(resolveAddress('музыка'),'https://www.google.com/search?q='+encodeURIComponent('музыка'));
});
test('bare IDNs accept the Unicode label separators recognized by URL',()=>{
 for(const dot of ['\u3002','\uFF0E','\uFF61']){
  assert.equal(resolveAddress('例え'+dot+'テスト'),'https://xn--r8jz45g.xn--zckzah/');
 }
});
