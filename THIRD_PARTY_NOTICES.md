# Third-party notices

The MIT license in LICENSE covers this project's original code. Dependency,
font, template and icon licenses remain with their respective authors; this
repository does not relicense them. Installed packages retain their notices.
No dependency binaries, node_modules, generated framework internals or fonts
are redistributed in this source repository.

## Retained source and assets

- Agent Native public workspace scaffold, host slots, skills, logos and design
  primitives: Builder.io, Core 0.146.5 / Toolkit 0.13.5. Both packages and the
  [upstream project](https://github.com/BuilderIO/agent-native) declare MIT.
  Framework authentication/chat internals are dependencies, not copied source.
- shadcn/ui component source: copyright 2023 shadcn, MIT (notice below).
- Lucide icons: Lucide contributors, ISC; Tabler icons: Paweł Kuna, MIT.
  They are imported packages, not proprietary product artwork.
- Inter: copyright 2016 The Inter Project Authors, SIL OFL 1.1 (notice below).
  JetBrains Mono: JetBrains s.r.o., SIL OFL 1.1, downloaded by next/font from
  Google Fonts at build time. Preserve each font's license when redistributing
  built assets. Neither font is committed to this repository.
- Next.js starter SVG assets: Vercel, MIT; original generic portal icon: this
  project's MIT license. Third-party trademarks are not granted by MIT.

## Dependency review for this release

The portal and sidecar have separate locked graphs. The release review checked
1,648 installed package/version entries and the npm/pnpm vulnerability audits.
The reviewed lockfiles reported zero known vulnerabilities at release review;
this is time-specific, not a guarantee of future safety. Run audits again before
installation and keep security patches compatible with pinned framework APIs.

Most dependencies are MIT, ISC, Apache-2.0 or BSD. Additional licenses include
MPL-2.0 (lightningcss, resvg, axe-core), LGPL-3.0-or-later (libvips binaries),
EPL-2.0 (elkjs), CC-BY-4.0 (caniuse-lite data), OFL-1.1 (fonts), Python-2.0,
BlueOak-1.0.0 and permissive dual-license alternatives. These components are
unmodified dependencies. Do not remove their license/source notices when
redistributing a container, binary or bundled product. Review platform-specific
optional packages as well as the selected production graph. Sources are at
[libvips](https://github.com/libvips/libvips),
[lightningcss](https://github.com/parcel-bundler/lightningcss),
[resvg](https://github.com/linebender/resvg), [axe-core](https://github.com/dequelabs/axe-core),
[elkjs](https://github.com/kieler/elkjs), and [caniuse-lite](https://github.com/browserslist/caniuse-lite).

Two transitive metadata exceptions were inspected: @better-fetch/fetch 1.2.2
omits the license metadata field but includes Bereket Engida's MIT LICENSE.
@builder.io/ai-utils 0.84.0 (an Agent Native dependency) has no license field,
repository field or packaged license notice. **Its redistribution permission
is not established by this project's MIT license.** This source release does
not redistribute that package. Before redistributing a prebuilt full-stack
image/product, obtain or verify its applicable license with Builder.io and
review all third-party distribution obligations. The Dockerfile is a local
build recipe, not a published binary image or a claim that every dependency
is MIT. Portal-only installation does not depend on ai-utils.

## MIT — retained Builder.io scaffold

Copyright (c) Builder.io

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to
do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## MIT — shadcn/ui

MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## SIL OFL 1.1 — Inter

Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter) Inter-Italic[opsz,wght].ttf: Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
