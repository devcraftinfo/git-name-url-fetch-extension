const assert = require("assert");
const { parseHTML } = require("linkedom");
const api = require("../capture.js");

function doc(html) {
  const { document } = parseHTML("<!DOCTYPE html><html><body>" + html + "</body></html>");
  return document;
}

function profileHtml(href) {
  return [
    "<div id='sidebar'>",
    "<h2>Languages</h2><div>English: Fluent</div><div>Russian: Native or Bilingual</div>",
    "<h2>Linked accounts</h2>",
    "<div class='card'>",
    "<div><span>GitHub</span> <span>Since 2022</span></div>",
    "<div class='name'>Drop+</div>",
    "<a href='" + href + "'>View profile</a>",
    "<div>2 followers</div>",
    "</div>",
    "<div class='other'><span>Stack Overflow</span><a href='https://stackoverflow.com/users/1'>View profile</a></div>",
    "</div>"
  ].join("");
}

const direct = doc(profileHtml("https://github.com/drop-user"));
const directFound = api.scanRoot(direct).find((item) => item.githubUrl);
assert.strictEqual(directFound.githubName, "Drop+");
assert.strictEqual(directFound.githubUrl, "https://github.com/drop-user");
assert.strictEqual(directFound.githubLogin, "drop-user");

const encoded = doc(profileHtml("https://www.upwork.com/ab/external?url=https%3A%2F%2Fgithub.com%2Fdrop-user"));
const encodedFound = api.scanRoot(encoded).find((item) => item.githubUrl);
assert.strictEqual(encodedFound.githubName, "Drop+");
assert.strictEqual(encodedFound.githubLogin, "drop-user");

const removedDoc = doc(profileHtml("https://github.com/drop-user"));
const card = removedDoc.querySelector(".card");
card.remove();
const removedFound = api.handleMutationRecords([{
  type: "childList",
  target: removedDoc.body,
  addedNodes: [],
  removedNodes: [card]
}]).find((item) => item.githubUrl);
assert.strictEqual(removedFound.githubName, "Drop+");
assert.strictEqual(removedFound.githubUrl, "https://github.com/drop-user");

const cleared = doc(profileHtml("https://github.com/drop-user"));
const link = cleared.querySelector("a");
const nameNode = cleared.querySelector(".name").firstChild;
const oldHref = link.getAttribute("href");
const oldName = nameNode.nodeValue;
link.setAttribute("href", "#");
nameNode.nodeValue = "";
const clearedFound = api.handleMutationRecords([
  { type: "characterData", target: nameNode, oldValue: oldName },
  { type: "attributes", target: link, attributeName: "href", oldValue: oldHref }
]);
const merged = clearedFound.reduce((acc, item) => api.mergeCapture(acc, item), { sources: {} });
assert.strictEqual(merged.githubName, "Drop+");
assert.strictEqual(merged.githubUrl, "https://github.com/drop-user");

const bio = doc("<p>See my writeup of <a href='https://github.com/facebook/react'>React</a>.</p>");
assert.strictEqual(api.scanRoot(bio).some((item) => item.githubUrl), false);

const payload = JSON.stringify({
  linkedExternalAccountsList: {
    edges: [
      { node: { name: "stackoverflow", userProfile: "https://stackoverflow.com/users/1/someone" } },
      { node: { name: "github", username: "Drop+", userProfile: "https:\\/\\/github.com\\/drop-user" } }
    ]
  }
});
const fromJson = api.scanText(payload, "network").find((item) => item.githubUrl);
assert.strictEqual(fromJson.githubLogin, "drop-user");
assert.strictEqual(fromJson.githubName, "Drop+");

const escaped = '{"name":"github","username":"Drop+","userProfile":"https:\\/\\/github.com\\/drop-user"}';
const fromEscaped = api.scanText(escaped, "network")[0];
assert.strictEqual(fromEscaped.githubUrl, "https://github.com/drop-user");
assert.strictEqual(fromEscaped.githubName, "Drop+");

const bare = '{"accountType":"github","userProfile":"drop-user"}';
assert.strictEqual(api.scanText(bare, "network")[0].githubLogin, "drop-user");

const realLink = doc([
  "<div class='profile'>",
  "<div><span>GitHub</span> <span>Since 2012</span></div>",
  "<div>Neil-Godfrey</div>",
  "<a href='https://github.com/godfreylabs/paid-daily'>View profile</a>",
  "</div>",
  "<div><span>Stack Overflow</span><a href='https://stackoverflow.com/users/1'>View profile</a></div>"
].join(""));
const fromAnchor = api.scanRoot(realLink).filter((item) => item.githubUrl);
assert.ok(fromAnchor.length >= 1);
fromAnchor.forEach((item) => {
  assert.strictEqual(item.githubUrl, "https://github.com/godfreylabs/paid-daily");
  assert.notStrictEqual(item.githubUrl, "https://github.com/Neil-Godfrey");
});
assert.ok(fromAnchor.some((item) => item.githubName === "Neil-Godfrey"));

const nameOnly = doc("<div><span>GitHub</span><div>Neil-Godfrey</div><a>View profile</a></div>");
assert.strictEqual(api.scanRoot(nameOnly).some((item) => item.githubUrl), false);

const repoMention = "Built with https://github.com/facebook/react in production.";
assert.deepStrictEqual(api.scanText(repoMention, "network"), []);

const locked = api.mergeCapture(
  { githubName: "Drop+", githubUrl: "https://github.com/drop-user", githubLogin: "drop-user", sources: { githubName: "card", githubUrl: "card", githubLogin: "card" } },
  { githubName: "Someone Else", githubUrl: "https://github.com/other", githubLogin: "other", source: "network" }
);
assert.strictEqual(locked.githubName, "Drop+");
assert.strictEqual(locked.githubUrl, "https://github.com/drop-user");

console.log("capture tests passed");
