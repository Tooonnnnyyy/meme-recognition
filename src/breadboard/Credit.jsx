import React from 'react'
import { Rich, useT } from '../i18n/react.jsx'

const SOURCE = 'https://commons.wikimedia.org/wiki/File:Multimeter_probes_on_breadboard.jpg', LICENCE = 'https://creativecommons.org/licenses/by/4.0/'
const link = href => text => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>

// Who took the photo. Its licence asks for the name, the licence and what was changed.
export function Credit({ of }) { const t = useT(); return <small className="credit"><Rich text={t(`breadboard.${of}.credit`)} tags={{ author: link(SOURCE), licence: link(LICENCE) }} /></small> }
