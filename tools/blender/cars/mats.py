"""Material table shared by the modeller, the Blender previews and (through the GLB) the three.js uber shader."""
# pattern ids understood by src/cars/materials.ts
PAT = dict(none=0, carbon=1, accent=2, rubber=3, brushed=4, heat=5, ink=6, base=7, mesh=8, suit=9)
# emissive channels
EMI = dict(none=0, tail=1, brake=2, head=3, ring=4, accent=5, tread=6, nozzle=7, hud=8, drl=9, tail2=10, white=11)

_T = [
    # name, rgb (linear), rough, metal, emissive, pattern
    ('paint', (.6, .02, .02), .3, .0, 'none', 'none'),
    ('glass', (.01, .012, .015), .03, 0, 'none', 'none'),
    ('lens', (.5, .5, .5), .02, 0, 'none', 'none'),
    ('carbon', (.018, .019, .021), .32, .0, 'none', 'carbon'),
    ('carbonsat', (.022, .023, .025), .55, .0, 'none', 'carbon'),
    ('plastic', (.012, .012, .013), .55, 0, 'none', 'none'),
    ('gloss', (.006, .006, .007), .12, 0, 'none', 'none'),
    ('gap', (.002, .002, .002), .9, 0, 'none', 'none'),
    ('rubber', (.016, .016, .017), .78, 0, 'none', 'rubber'),
    ('titan', (.30, .29, .28), .34, 1, 'none', 'brushed'),
    ('steel', (.55, .56, .58), .24, 1, 'none', 'brushed'),
    ('dark', (.06, .062, .066), .38, 1, 'none', 'none'),
    ('burnt', (.42, .34, .30), .28, 1, 'none', 'heat'),
    ('gold', (.80, .52, .16), .30, 1, 'none', 'none'),
    ('accent', (.8, .8, .8), .30, 0, 'none', 'accent'),
    ('ink', (.02, .02, .02), .4, 0, 'none', 'ink'),
    ('base', (.6, .02, .02), .3, 0, 'none', 'base'),
    ('interior', (.02, .02, .022), .8, 0, 'none', 'none'),
    ('suit', (.55, .55, .56), .7, 0, 'none', 'suit'),
    ('helmet', (.8, .8, .8), .18, 0, 'none', 'accent'),
    ('visor', (.01, .01, .012), .05, 0, 'none', 'none'),
    ('grille', (.02, .02, .021), .5, .3, 'none', 'mesh'),
    ('chrome', (.8, .8, .82), .08, 1, 'none', 'none'),
    ('e_tail', (.05, .0, .0), .3, 0, 'tail', 'none'),
    ('e_tail2', (.05, .0, .0), .3, 0, 'tail2', 'none'),
    ('e_brake', (.05, .0, .0), .3, 0, 'brake', 'none'),
    ('e_head', (.2, .2, .2), .2, 0, 'head', 'none'),
    ('e_drl', (.2, .2, .2), .2, 0, 'drl', 'none'),
    ('e_ring', (.05, .05, .05), .3, 0, 'ring', 'none'),
    ('e_accent', (.05, .05, .05), .3, 0, 'accent', 'none'),
    ('e_tread', (.01, .01, .01), .6, 0, 'tread', 'none'),
    ('e_nozzle', (.05, .04, .04), .5, 0, 'nozzle', 'none'),
    ('e_hud', (.01, .01, .01), .4, 0, 'hud', 'none'),
]
M = {t[0]: i for i, t in enumerate(_T)}
TABLE = [dict(name=n, rgb=c, rough=r, metal=m, emi=EMI[e], pat=PAT[p]) for n, c, r, m, e, p in _T]
