#!/usr/bin/env node
/**
 * App Store Guideline 2.5.2 guard for iOS plugin sources.
 *
 * Blocks dynamic dispatch, Selector(...) / responds(to:) probing, KVC setValue(..., forKey:),
 * and leftover allowlist comments so iOS plugin sources use pure public APIs only.
 *
 * Usage:
 *   node scripts/check-ios-app-store-2-5-2.mjs
 *   node scripts/check-ios-app-store-2-5-2.mjs --self-test
 *
 * Self-test fixtures cover implicit-self KVC, paren-in-string boundaries, Selector/responds(to:), and runtime keys.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".build",
  ".gradle",
  "Pods",
  "DerivedData",
  ".swiftpm",
  ".git",
  "example-app",
]);

/** @type {{ id: string, pattern: RegExp }[]} */
const HARD_BAN_RULES = [
  { id: "NSSelectorFromString", pattern: /\bNSSelectorFromString\s*\(/g },
  { id: "performSelector", pattern: /\bperformSelector\s*\(/g },
  { id: "NSClassFromString", pattern: /\bNSClassFromString\s*\(/g },
  { id: "methodSwizzling", pattern: /swizzl/gi },
  { id: "dlopen", pattern: /\bdlopen\s*\(/g },
  { id: "dlsym", pattern: /\bdlsym\s*\(/g },
  { id: "selectorInitializer", pattern: /\bSelector\s*(?:\.\s*init)?\s*\(/g },
  { id: "respondsToSelector", pattern: /\bresponds\s*\(\s*to\s*:/g },
  { id: "deadAllowlistComment", pattern: /appstore-2\.5\.2-allow:/g },
];

/** @type {{ id: string, pattern: RegExp }[]} */
const RUNTIME_NAME_RULES = [
  { id: "forKeyConcatenation", pattern: /forKey:\s*"[^"]*"\s*\+/g },
  { id: "selectorConcatenation", pattern: /Selector\s*(?:\.\s*init)?\s*\(\s*[^)]*\+/g },
  {
    id: "forKeyInterpolatedString",
    pattern: /forKey:\s*"[^"]*\\\([^"]*"/g,
  },
  {
    id: "selectorInterpolatedString",
    pattern: /Selector\s*(?:\.\s*init)?\s*\(\s*"[^"]*\\\([^"]*"\s*\)/g,
  },
  {
    id: "stringConcatKeyAssignment",
    pattern: /\b(?:let|var)\s+\w+\s*=\s*"[^"]*"\s*\+/g,
  },
  {
    id: "selectorIdentifierArgument",
    pattern: /Selector\s*(?:\.\s*init)?\s*\(\s*[a-z_][a-zA-Z0-9_]*\s*\)/g,
  },
];

const QUALIFIED_FOR_KEY = /forKey:\s*[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)+/;
const INLINE_FOR_KEY = /forKey:\s*#*"/;
const UNQUALIFIED_FOR_KEY = /forKey:\s*(?![A-Za-z_][\w]*\.)[A-Za-z_][\w]*\s*[,)]/;

function walkSwiftFiles(rootDir) {
  const out = [];
  const stack = [rootDir];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        stack.push(path.join(dir, e.name));
        continue;
      }
      if (e.isFile() && e.name.endsWith(".swift")) {
        out.push(path.join(dir, e.name));
      }
    }
  }
  out.sort();
  return out;
}

function lineNumberAtIndex(text, index) {
  return text.slice(0, index).split(/\r?\n/).length;
}

function lineTextAt(text, lineNumber) {
  const lines = text.split(/\r?\n/);
  return (lines[lineNumber - 1] ?? "").trim();
}

function collectMatches(txt, pattern) {
  const re = new RegExp(pattern.source, pattern.flags);
  const hits = [];
  let match = re.exec(txt);
  while (match) {
    hits.push({ index: match.index, length: match[0].length });
    match = re.exec(txt);
  }
  return hits;
}

function findClosingParen(txt, openIndex) {
  let depth = 0;
  let i = openIndex;
  let inLineComment = false;
  let inBlockComment = false;
  let inString = false;
  let stringQuote = "";
  let escape = false;

  while (i < txt.length) {
    const ch = txt[i];
    const next = txt[i + 1];

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
      }
      i++;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (inString) {
      if (escape) {
        escape = false;
        i++;
        continue;
      }
      if (ch === "\\") {
        escape = true;
        i++;
        continue;
      }
      if (ch === stringQuote) {
        inString = false;
      }
      i++;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      stringQuote = ch;
      i++;
      continue;
    }

    if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        return i + 1;
      }
    }
    i++;
  }
  return -1;
}

function isEscaped(source, index) {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && source[pos] === "\\") {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

function findUnescapedDelimiter(source, start, delimiter, stopAtNewline = false) {
  let pos = start;
  while (pos < source.length) {
    if (stopAtNewline && source[pos] === "\n") {
      return -1;
    }
    if (source.startsWith(delimiter, pos) && !isEscaped(source, pos)) {
      return pos;
    }
    pos += 1;
  }
  return -1;
}

function findBareRegexClose(source, start) {
  let pos = start;
  while (pos < source.length) {
    const ch = source[pos];
    if (ch === "\n" || ch === "\r") {
      return -1;
    }
    if (ch === "\\") {
      if (pos + 1 >= source.length || source[pos + 1] === "\n" || source[pos + 1] === "\r") {
        return -1;
      }
      pos += 2;
      continue;
    }
    if (ch === "/") {
      const prevCh = source[pos - 1];
      const prevIsUnescapedSpace =
        (prevCh === " " || prevCh === "\t") && !isEscaped(source, pos - 1);
      return prevIsUnescapedSpace ? -1 : pos;
    }
    pos += 1;
  }
  return -1;
}

function canStartBareRegex(emittedOut, precededBySpaceOrComment, source, slashIndex) {
  // Per Swift SE-0354, `/` followed by non-whitespace at start-of-input or after
  // whitespace/comments cannot be infix division; it starts a bare regex or prefix op.
  if (precededBySpaceOrComment) {
    return true;
  }
  if (emittedOut.length === 0) {
    return true;
  }
  const prev = emittedOut[emittedOut.length - 1];
  if ("([{,;:".includes(prev)) {
    return true;
  }
  if (prev === "!" || prev === "?") {
    if (/(?:^|[\s([{},;:=+\-*%<>^~?:&|!])try[!?]$/.test(emittedOut)) {
      return true;
    }
    if (prev === "!") {
      const beforeBangs = source.slice(0, slashIndex).replace(/!+$/, "");
      return (
        beforeBangs.length === 0 ||
        beforeBangs.endsWith("*/") ||
        /[\s([{,;:=+\-*%<>^~?:&|]$/.test(beforeBangs)
      );
    }
    return false;
  }
  // Only strict Swift reserved keywords (never contextual keywords like `copy`/`unsafe`/`yield`).
  return /(?:^|[\s([{},;:=+\-*%<>^~?:&|!])(?:return|throw|try|await|if|else|guard|while|switch|case|where|in|do|repeat|as|is|for|catch|defer|default)$/.test(
    emittedOut,
  );
}

function countHashes(source, start) {
  let count = 0;
  while (source[start + count] === "#") {
    count += 1;
  }
  return count;
}

function readBlockCommentMasked(source, start) {
  let i = start + 2;
  let depth = 1;
  let out = "  ";
  while (i < source.length && depth > 0) {
    const pair = source.slice(i, i + 2);
    if (pair === "/*") {
      depth += 1;
      out += "  ";
      i += 2;
    } else if (pair === "*/") {
      depth -= 1;
      out += "  ";
      i += 2;
    } else {
      out += source[i] === "\n" ? "\n" : " ";
      i += 1;
    }
  }
  return { out, next: i };
}

function maskSwift(source, maskStrings) {
  let out = "";
  let i = 0;
  let lastTokenWasSpaceOrComment = true;
  /** @type {Array<{kind: "code", parenDepth: number} | {kind: "string", hashes: number, multiline: boolean}>} */
  const stack = [{ kind: "code", parenDepth: 0 }];

  const maskChar = (ch) => (maskStrings && ch !== "\n" ? " " : ch);
  const maskSlice = (slice) =>
    maskStrings ? slice.replace(/[^\n]/g, " ") : slice;

  while (i < source.length) {
    const top = stack[stack.length - 1];
    const ch = source[i];
    const next = source[i + 1];

    if (top.kind === "code") {
      if (ch === "/" && next === "/") {
        while (i < source.length && source[i] !== "\n") {
          out += " ";
          i += 1;
        }
        lastTokenWasSpaceOrComment = true;
        continue;
      }
      if (ch === "/" && next === "*") {
        const block = readBlockCommentMasked(source, i);
        out += block.out;
        i = block.next;
        lastTokenWasSpaceOrComment = true;
        continue;
      }
      if (ch === "#") {
        const hashes = countHashes(source, i);
        if (source.slice(i + hashes, i + hashes + 3) === '"""') {
          out += maskSlice(source.slice(i, i + hashes + 3));
          i += hashes + 3;
          stack.push({ kind: "string", hashes, multiline: true });
          lastTokenWasSpaceOrComment = false;
          continue;
        }
        if (source[i + hashes] === '"') {
          out += maskSlice(source.slice(i, i + hashes + 1));
          i += hashes + 1;
          stack.push({ kind: "string", hashes, multiline: false });
          lastTokenWasSpaceOrComment = false;
          continue;
        }
        if (source[i + hashes] === "/") {
          const closeDelim = `/${"#".repeat(hashes)}`;
          const closeIdx = findUnescapedDelimiter(source, i + hashes + 1, closeDelim);
          const endIdx = closeIdx === -1 ? source.length : closeIdx + closeDelim.length;
          out += maskSlice(source.slice(i, endIdx));
          i = endIdx;
          lastTokenWasSpaceOrComment = false;
          continue;
        }
      }
      if (
        ch === "/" &&
        next !== undefined &&
        next !== "/" &&
        next !== "*" &&
        next !== " " &&
        next !== "\t" &&
        next !== "\n" &&
        next !== "\r" &&
        canStartBareRegex(out, lastTokenWasSpaceOrComment, source, i)
      ) {
        const closeIdx = findBareRegexClose(source, i + 1);
        if (closeIdx !== -1) {
          out += maskSlice(source.slice(i, closeIdx + 1));
          i = closeIdx + 1;
          lastTokenWasSpaceOrComment = false;
          continue;
        }
      }
      if (source.slice(i, i + 3) === '"""') {
        out += maskSlice('"""');
        i += 3;
        stack.push({ kind: "string", hashes: 0, multiline: true });
        lastTokenWasSpaceOrComment = false;
        continue;
      }
      if (ch === '"') {
        out += maskChar(ch);
        i += 1;
        stack.push({ kind: "string", hashes: 0, multiline: false });
        lastTokenWasSpaceOrComment = false;
        continue;
      }
      if (stack.length > 1) {
        if (ch === "(") {
          top.parenDepth += 1;
        } else if (ch === ")") {
          top.parenDepth -= 1;
          if (top.parenDepth === 0) {
            stack.pop();
          }
        }
      }
      out += ch;
      lastTokenWasSpaceOrComment = /\s/.test(ch);
      i += 1;
      continue;
    }

    // String literal state (supports raw #...# delimiters, multiline """, and \(...) / \#(...) interpolations)
    const escPrefix = `\\${"#".repeat(top.hashes)}`;
    if (source.startsWith(escPrefix, i)) {
      const afterEsc = i + escPrefix.length;
      if (source[afterEsc] === "(") {
        out += maskSlice(escPrefix) + "(";
        i = afterEsc + 1;
        stack.push({ kind: "code", parenDepth: 1 });
        lastTokenWasSpaceOrComment = false;
        continue;
      }
      if (afterEsc < source.length) {
        out += maskSlice(source.slice(i, afterEsc + 1));
        i = afterEsc + 1;
        continue;
      }
    }

    const closeDelim = `${top.multiline ? '"""' : '"'}${"#".repeat(top.hashes)}`;
    if (source.startsWith(closeDelim, i)) {
      out += maskSlice(closeDelim);
      i += closeDelim.length;
      stack.pop();
      lastTokenWasSpaceOrComment = false;
      continue;
    }

    out += maskChar(ch);
    i += 1;
  }

  return out;
}

function nextSetValueSite(txt, from) {
  const dotRe = /\.setValue\s*\(/g;
  dotRe.lastIndex = from;
  const dotMatch = dotRe.exec(txt);
  const dot = dotMatch ? dotMatch.index : -1;

  const word = /\bsetValue\s*\(/g;
  word.lastIndex = from;
  let implicit = -1;
  let match = word.exec(txt);
  while (match) {
    const idx = match.index;
    if (idx > 0 && txt[idx - 1] === ".") {
      match = word.exec(txt);
      continue;
    }
    implicit = idx;
    break;
  }

  if (dot === -1 && implicit === -1) {
    return null;
  }
  if (dot !== -1 && (implicit === -1 || dot <= implicit)) {
    return { index: dot, implicit: false };
  }
  return { index: implicit, implicit: true };
}

function findSetValueCalls(maskedTxt, rawTxt) {
  const calls = [];
  let search = 0;
  while (search < maskedTxt.length) {
    const site = nextSetValueSite(maskedTxt, search);
    if (!site) {
      break;
    }
    const open = maskedTxt.indexOf("(", site.index);
    if (open === -1) {
      break;
    }
    const end = findClosingParen(maskedTxt, open);
    if (end === -1) {
      break;
    }
    calls.push({
      start: site.index,
      end,
      maskedBody: maskedTxt.slice(site.index, end),
      body: rawTxt.slice(site.index, end),
      implicit: site.implicit,
    });
    // Advance past only the opening "(" so nested setValue calls are scanned independently.
    search = open + 1;
  }
  return calls;
}

function findTopLevelKvcArg(maskedBody, rawBody) {
  const open = maskedBody.indexOf("(");
  if (open === -1) {
    return null;
  }

  let paren = 1;
  let bracket = 0;
  let brace = 0;
  let argStart = open + 1;

  for (let i = open + 1; i < maskedBody.length; i += 1) {
    const ch = maskedBody[i];
    if (ch === "(") paren += 1;
    else if (ch === ")") paren -= 1;
    else if (ch === "[") bracket += 1;
    else if (ch === "]") bracket -= 1;
    else if (ch === "{") brace += 1;
    else if (ch === "}") brace -= 1;

    const atArgEnd =
      (ch === "," && paren === 1 && bracket === 0 && brace === 0) ||
      (ch === ")" && paren === 0 && bracket === 0 && brace === 0);
    if (atArgEnd) {
      const maskedArg = maskedBody.slice(argStart, i);
      if (/^\s*forKey(?:Path)?\s*:/.test(maskedArg)) {
        // Keep trailing delimiter ("," or ")") so UNQUALIFIED_FOR_KEY matches verbatim.
        return rawBody.slice(argStart, i + 1);
      }
      argStart = i + 1;
    }
  }

  return null;
}

function checkSetValueKvc(call, txt, fileLabel) {
  const kvcArg = findTopLevelKvcArg(call.maskedBody, call.body);
  if (!kvcArg) {
    return [];
  }

  const line = lineNumberAtIndex(txt, call.start);
  const hits = [];

  if (INLINE_FOR_KEY.test(kvcArg)) {
    hits.push({
      rule: "kvcInlineStringForKey",
      line,
      text: lineTextAt(txt, line),
      file: fileLabel,
    });
  }

  if (UNQUALIFIED_FOR_KEY.test(kvcArg)) {
    hits.push({
      rule: "kvcUnqualifiedIdentifierForKey",
      line,
      text: lineTextAt(txt, line),
      file: fileLabel,
    });
  }

  if (QUALIFIED_FOR_KEY.test(kvcArg)) {
    hits.push({
      rule: "kvcQualifiedForKey",
      line,
      text: lineTextAt(txt, line),
      file: fileLabel,
    });
  }

  if (hits.length === 0) {
    hits.push({
      rule: "kvcForKey",
      line,
      text: lineTextAt(txt, line),
      file: fileLabel,
    });
  }

  return hits;
}

function scanText(txt, fileLabel = "<inline>") {
  const hits = [];
  const noComments = maskSwift(txt, false);
  const codeOnly = maskSwift(txt, true);

  for (const rule of HARD_BAN_RULES) {
    const surface = rule.id === "deadAllowlistComment" ? txt : codeOnly;
    for (const match of collectMatches(surface, rule.pattern)) {
      const line = lineNumberAtIndex(txt, match.index);
      hits.push({ rule: rule.id, line, text: lineTextAt(txt, line), file: fileLabel });
    }
  }

  for (const rule of RUNTIME_NAME_RULES) {
    for (const match of collectMatches(noComments, rule.pattern)) {
      if (codeOnly[match.index] === " ") {
        continue;
      }
      const line = lineNumberAtIndex(txt, match.index);
      hits.push({ rule: rule.id, line, text: lineTextAt(txt, line), file: fileLabel });
    }
  }

  for (const call of findSetValueCalls(codeOnly, noComments)) {
    hits.push(...checkSetValueKvc(call, txt, fileLabel));
  }

  return hits;
}

function scanFile(filePath) {
  const txt = fs.readFileSync(filePath, "utf8");
  const rel = path.relative(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
    filePath,
  );
  return scanText(txt, rel);
}

function runSelfTest() {
  const good = `
    picker.tintColor = color
    label.textColor = color
    button.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
    // Selector("setTextColor:") is not used here
    let note = "Selector(\\"setTextColor:\\")"
    let note2 = "Selector(key)"
    let text = "setValue(color, forKey: key)"
    slider.setValue(defaults.float(forKey: "volume"), animated: true)
    let ratio = a / b / c
    let tightRatio = a/b/c
    let propRatio = obj.in/2/3
    let prefixPath = /User.name // NSClassFromString(name)
  `;
  const badConditionalTryBareRegex = `if try /"/.wholeMatch(in: text) != nil { let c = NSClassFromString(className) }`;
  const badIfBareRegex = `if /"/.firstMatch(in: text) != nil { let c = NSClassFromString(className) }`;
  const badNewlineBareRegex = `let x = 1\n/"/.firstMatch(in: text)\nlet c = NSClassFromString(className)`;
  const badEscapedExtendedRegex = `let pattern = #/a\\/#"b/#\nlet sel = Selector("test:")`;
  const badDoubleBackslashExtendedRegex = `let pattern = #/a\\\\/#\nlet sel = Selector("test:")`;
  const badBareRegex = `let pattern = /"/\nlet sel = Selector("test:")`;
  const badRawEscapedQuote = `let s = #"a\\#"#b"#; let t = Selector("test:")`;
  const badExtendedRegex = `let z = #/"/#; let u = Selector("test:")`;
  const badSelectorDotInit = `let x = Selector.init("test:")`;
  const badNestedSetValue = `outer.setValue(inner.setValue(color, forKey: "textColor"), animated: true)`;
  const badRawStringBeforeSelector = `
    let quote = #"a"b"#
    let sel = Selector("test:")
  `;
  const badInterpolatedResponds = `let result = "valid: \\(picker.responds(to: sel))"`;
  const badInterpolatedClass = `let description = "\\(NSClassFromString(className))"`;
  const badRawInterpolatedClass = `let description = #"\\#(NSClassFromString(className))"#`;
  const badStringWithUnclosedCall = `
    let text = "setValue("
    picker.setValue(color, forKey: "textColor")
  `;
  const badRawArgSetValue = `picker.setValue(#"a")b"#, forKey: "textColor")`;
  const badSpacedResponds = `picker.responds(to : sel)`;
  const badCommentedResponds = `picker.responds(to /* note */ : sel)`;
  const badQualified = `
    picker.setValue(color, forKey: StaticKeys.textColorKey)
  `;
  const badAdjacent = `
    picker.setValue(b, forKey: "textColor")
  `;
  const badInterpolation = `Selector("set\\(name):")`;
  const badImplicit = `setValue(color, forKey: "textColor")`;
  const badParenInString = `picker.setValue(")", forKey: "textColor")`;
  const badRuntimeKey = `let key = "text" + "Color"; picker.setValue(color, forKey: key)`;
  const badUnqualifiedKey = `picker.setValue(color, forKey: key)`;
  const badSelectorId = `Selector(key)`;
  const badSelectorLiteral = `Selector("setTextColor:")`;
  const badRespondsTo = `picker.responds(to: sel)`;
  const badComputedCallKey = `picker.setValue(color, forKey: makeKey())`;
  const badComputedSubscriptKey = `picker.setValue(color, forKey: keys[0])`;
  const badComputedTernaryKey = `picker.setValue(color, forKey: flag ? "textColor" : "tintColor")`;
  const badForKeyPath = `picker.setValue(color, forKeyPath: "text.color")`;
  const badSpacedDotForKey = `picker.setValue (color, forKey: "textColor")`;
  const badSpacedDotForKeyPath = `picker.setValue (color, forKeyPath: "text.color")`;
  const badSpacedImplicitForKey = `setValue (color, forKey: "textColor")`;

  const expectations = [
    [good, 0, "good fixture"],
    [badConditionalTryBareRegex, "NSClassFromString", "bare regex after try keyword before NSClassFromString"],
    [badIfBareRegex, "NSClassFromString", "bare regex after if keyword before NSClassFromString"],
    [badNewlineBareRegex, "NSClassFromString", "bare regex at start of line before NSClassFromString"],
    [badEscapedExtendedRegex, "selectorInitializer", "escaped slash inside extended regex before Selector"],
    [badDoubleBackslashExtendedRegex, "selectorInitializer", "escaped backslash before closing extended regex"],
    [badBareRegex, "selectorInitializer", "bare regex containing quote before Selector"],
    [badRawEscapedQuote, "selectorInitializer", "raw string escaped quote before Selector"],
    [badExtendedRegex, "selectorInitializer", "extended regex literal containing quote before Selector"],
    [badSelectorDotInit, "selectorInitializer", "Selector.init explicit initializer"],
    [badNestedSetValue, "kvcInlineStringForKey", "nested setValue with forKey"],
    [badRawStringBeforeSelector, "selectorInitializer", "raw string with embedded quote before Selector"],
    [badInterpolatedResponds, "respondsToSelector", "interpolated responds(to:)"],
    [badInterpolatedClass, "NSClassFromString", "interpolated NSClassFromString"],
    [badRawInterpolatedClass, "NSClassFromString", "raw interpolated NSClassFromString"],
    [badStringWithUnclosedCall, "kvcInlineStringForKey", "string containing setValue( before real call"],
    [badRawArgSetValue, "kvcInlineStringForKey", "raw string argument containing paren"],
    [badSpacedResponds, "respondsToSelector", "responds(to : ...) with whitespace"],
    [badCommentedResponds, "respondsToSelector", "responds(to /* comment */ : ...)"],
    [badQualified, "kvcQualifiedForKey", "qualified static forKey"],
    [badAdjacent, "kvcInlineStringForKey", "inline forKey"],
    [badInterpolation, "selectorInterpolatedString", "selector interpolation"],
    [badImplicit, "kvcInlineStringForKey", "implicit self setValue"],
    [badParenInString, "kvcInlineStringForKey", "paren inside string literal"],
    [badRuntimeKey, "stringConcatKeyAssignment", "runtime key concat"],
    [badUnqualifiedKey, "kvcUnqualifiedIdentifierForKey", "unqualified forKey identifier"],
    [badSelectorId, "selectorIdentifierArgument", "selector identifier"],
    [badSelectorLiteral, "selectorInitializer", "selector initializer"],
    [badRespondsTo, "respondsToSelector", "responds(to:) check"],
    [badComputedCallKey, "kvcForKey", "computed function call forKey"],
    [badComputedSubscriptKey, "kvcForKey", "computed subscript forKey"],
    [badComputedTernaryKey, "kvcForKey", "computed ternary forKey"],
    [badForKeyPath, "kvcForKey", "forKeyPath call"],
    [badSpacedDotForKey, "kvcInlineStringForKey", "spaced dot setValue forKey"],
    [badSpacedDotForKeyPath, "kvcForKey", "spaced dot setValue forKeyPath"],
    [badSpacedImplicitForKey, "kvcInlineStringForKey", "spaced implicit setValue forKey"],
  ];

  for (const [fixture, expect, label] of expectations) {
    const hits = scanText(fixture);
    if (expect === 0) {
      if (hits.length !== 0) {
        console.error(`[ios-2.5.2] self-test FAIL: ${label}`);
        process.exit(1);
      }
      continue;
    }
    if (!hits.some((h) => h.rule === expect)) {
      console.error(`[ios-2.5.2] self-test FAIL: expected ${expect} for ${label}`);
      process.exit(1);
    }
  }

  const copyDivisionFixture = [
    "let copy = 12",
    "let ratio = copy/2 // NSClassFromString(name)",
    'let n = copy/(NSClassFromString("NSObject") == nil ? 1 : 2)/3',
  ].join("\n");
  const copyHits = scanText(copyDivisionFixture);
  if (
    copyHits.length !== 1 ||
    copyHits[0].rule !== "NSClassFromString" ||
    copyHits[0].line !== 3
  ) {
    console.error(
      `[ios-2.5.2] self-test FAIL: copy division fixture expected only line 3 NSClassFromString, got ${JSON.stringify(copyHits)}`,
    );
    process.exit(1);
  }

  const exactSingleLineFixtures = [
    ['let n = numerator!/Double(NSClassFromString(name) != nil ? 1 : 2)/denominator', "postfix force-unwrap division"],
    ['let n = a!!/Double(NSClassFromString(name) != nil ? 1 : 2)/b', "double force-unwrap division"],
    ['let n = (a + b)!/Double(NSClassFromString(name) != nil ? 1 : 2)/c', "grouped force-unwrap division"],
    ['let n = a/Double(NSClassFromString(name) != nil ? 1 : 2)/b', "tight arithmetic division"],
    ['let p = "dir"/(NSClassFromString(name) != nil ? "a" : "b")/"file"', "string-operand custom slash"],
    ['let ok = !/"/.isEmpty; let c = NSClassFromString(name)', "bare regex after prefix bang"],
    ['let ok = !!/"/.isEmpty; let c = NSClassFromString(name)', "bare regex after double prefix bang"],
    ['let ok = try!/"/.wholeMatch(in: text) != nil; let c = NSClassFromString(name)', "bare regex after try!"],
    ['let ok = try?/"/.wholeMatch(in: text) != nil; let c = NSClassFromString(name)', "bare regex after try?"],
    ['let ok = unsafe /"/.firstMatch(in: text) != nil; let c = NSClassFromString(name)', "bare regex after unsafe keyword"],
    ['let r = /"\\ /; let c = NSClassFromString(name)', "bare regex ending with escaped space"],
    ['let n = πif/Double(NSClassFromString(name) != nil ? 1 : 2)/2', "Unicode identifier ending with reserved keyword before division"],
    ['let n = πtry!/Double(NSClassFromString(name) != nil ? 1 : 2)/2', "Unicode identifier ending with try! before division"],
    ['let n = 🐶in/Double(NSClassFromString(name) != nil ? 1 : 2)/2', "Emoji identifier ending with reserved keyword before division"],
    ['let n = π!/Double(NSClassFromString(name) != nil ? 1 : 2)/2', "Unicode identifier with postfix bang before division"],
  ];
  for (const [fixture, label] of exactSingleLineFixtures) {
    const hits = scanText(fixture);
    if (hits.length !== 1 || hits[0].rule !== "NSClassFromString" || hits[0].line !== 1) {
      console.error(
        `[ios-2.5.2] self-test FAIL: ${label} expected single line-1 NSClassFromString, got ${JSON.stringify(hits)}`,
      );
      process.exit(1);
    }
  }

  const badAllowlistComment = `
    // appstore-2.5.2-allow: should not waive KVC
    picker.setValue(color, forKey: StaticKeys.textColorKey)
  `;
  const allowHits = scanText(badAllowlistComment);
  if (
    !allowHits.some((h) => h.rule === "kvcQualifiedForKey") ||
    !allowHits.some((h) => h.rule === "deadAllowlistComment")
  ) {
    console.error("[ios-2.5.2] self-test FAIL: allowlist comment should not waive KVC");
    process.exit(1);
  }

  console.log("[ios-2.5.2] self-test OK");
}

if (process.argv.includes("--self-test")) {
  runSelfTest();
  process.exit(0);
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const iosSources = path.join(repoRoot, "ios", "Sources");

if (!fs.existsSync(iosSources)) {
  console.error(`[ios-2.5.2] ERROR: missing ${iosSources}`);
  process.exit(2);
}

runSelfTest();

const violations = [];
for (const file of walkSwiftFiles(iosSources)) {
  violations.push(...scanFile(file));
}

if (violations.length) {
  console.error("[ios-2.5.2] FAIL");
  for (const v of violations) {
    console.error(`- ${v.rule}: ${v.file}:${v.line}: ${v.text}`);
  }
  process.exit(1);
}

console.log("[ios-2.5.2] OK");
process.exit(0);
