// Which page a link opens: # two photos one hole apart, #check the person's own board,
// #practice faults to find in 3D. Plain names, because some hosts pass on nothing else.
const PAGES = ['check', 'practice']
export const pageOf = hash => PAGES.find(name => name === hash.replace(/^#\/?/, '')) || 'front'
