import React, { useEffect, useState } from 'react'

// A photo that can stand up: the button for it, and the 3D view once it was asked for. That view
// is large, so it comes after the answer, and the button only when it is there.
// photo: ref to the PhotoView it grows out of. frameOf(): the pixels of its picture.
// solid: what to show (see photo/solid.js), or null. ready: the answer has been told.
// onTold: what was moved meanwhile has been seen in 3D. flat: the parts cut out of the photo, for a board
// whose parts nobody has named: it lies on top as long as one looks from where the phone was. onTouch: a hole was touched in 3D.
export function Turnable({ t, photo, frameOf, found, solid, flat = null, ways, nameOf, legOf, ready, onTold, onTouch = null }) {
  const [view, setView] = useState(null), [state, setState] = useState(null), on = Boolean(solid && ready), { View } = view || {}
  useEffect(() => { if (!on || view) return undefined; let gone = false; import('./Lift.jsx').then(m => { if (!gone) setView({ View: m.default }) }, () => {}); return () => { gone = true } }, [on])
  useEffect(() => { if (!solid) setState(null) }, [solid])
  if (!View || !solid || !(state || ready)) return null
  const up = state === 'up'
  return <>
    {state && <View photo={photo} frameOf={frameOf} found={found} {...solid} legs={solid.legs && Object.entries(solid.legs).map(([hole, leg]) => [hole, legOf(leg)])} ways={ways} ends={[['pin:13', t('breadboard.tag.signal')], ['pin:GND', t('breadboard.tag.ground')]]} nameOf={nameOf} up={up} flat={flat} label={t('breadboard.lift.label')} onTold={onTold} onTouch={onTouch} onGone={() => setState(null)} onFailed={() => setView({})} />}
    <button type="button" className={up ? 'turn up' : 'turn'} aria-label={t(up ? 'breadboard.lift.flat' : 'breadboard.lift.label')} onClick={() => setState(up ? 'down' : 'up')}>{t(up ? 'breadboard.lift.back' : 'breadboard.lift.open')}</button>
  </>
}
