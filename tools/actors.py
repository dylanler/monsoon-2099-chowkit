"""Chow Kit joint meshes. Executed by city.py with its palette and mesh builders."""
rubber='111825'; seam='2c3747'; ceramic='43526b'; tape='c2ced1'
shell='ffab15'; lining='b84312'; cloth='343448'; mask='121523'
ember='litff2716'; signal='lit5efbff'

def band(y,w,d,c,h=.018,z=0):
    loft([(y,w,d,0,z),(y+h,w,d,0,z)],c,16,True)

def panel(rows,c,n=14):
    # Open across the face. Arc length can change from chin to crown.
    pts=[]
    for y,w,d,z,cut in rows:
        for i in range(n+1):
            a=cut+(tau-2*cut)*i/n
            pts.append((w*sin(a),y,z+d*cos(a)))
    add(pts,[(k,k+1,k+n+2,k+n+1) for j in range(len(rows)-1)
             for k in range(j*(n+1),j*(n+1)+n)],c,True)
    for side in [0,n]:
        edge=pts[side::n+1]
        for p,q in zip(edge,edge[1:]):tube(p,q,.009,rubber,6)

def hem(s,hero):
    # Each coat tail wraps from the front opening around to the split at the back.
    n=11
    pts=[]
    for j,(y,w,d,z) in enumerate([(.07,.175,.148,0),(-.06,.204,.169,0),
                (-.235,.247,.19,-.025),(-.335,.279,.219,-.046),(-.36,.29,.22,-.054),(-.396,.284,.218,-.063)]):
        for i in range(n+1):
            a=.76+(pi-.8)*i/n
            fold=1+sin(a*11)*.056
            hemLift=(.11*cos(a)+.032*sin(a*4))*(j/5)
            if not hero and j==5: hemLift-=R.uniform(.018,.205)
            pts.append((s*w*sin(a)*fold,y+hemLift,z+d*cos(a)*fold))
    for j in range(5):
        for i in range(n):
            k=j*(n+1)+i
            f=(k,k+1,k+n+2,k+n+1)
            c=(shell if hero else cloth) if j!=3 else (tape if hero else seam)
            if i in [0,n-1]:c=rubber
            add([pts[v] for v in f],[(0,1,2,3) if s>0 else (3,2,1,0)],c)

def legs(s,side,hero):
    loft([(-.455,.069,.085),(-.36,.088,.091),(-.305,.079,.094),
          (-.279,.09,.11),(-.15,.103,.115),(.049,.1,.107)],rubber,12,True,.15,.01)
    for y in [-.21,-.291]:band(y,.106,.121,seam,.026)
    box(s*.094,-.223,.021,.063,.165,.144,ceramic,(.12,0,0))
    box(s*.116,-.184,.023,.041,.056,.152,seam,(.12,0,0))
    node('thigh'+side)
    loft([(-.414,.064,.078),(-.26,.067,.068),(-.192,.078,.099),
          (-.086,.087,.096),(.041,.072,.082)],seam,12,True,.05,.009)
    ball(0,-.025,.071,.081,.102,.048,ceramic)
    band(-.163,.086,.105,lining if hero else rubber,.028)
    loft([(-.485,.088,.158,0,.046),(-.431,.089,.157,0,.046),
          (-.386,.076,.14,0,.043),(-.317,.073,.084),(-.272,.084,.081)],rubber,12)
    for y in [-.35,-.308,-.284]:band(y,.079,.092,ceramic,.012)
    box(0,-.473,.053,.16,.041,.277,mask)
    box(0,-.394,-.082,.105,.019,.009,shell if hero else '8b3741')
    node('shin'+side)

def jacket(outer):
    loft([(-.066,.159,.128),(.046,.17,.139),(.09,.152,.124),(.143,.168,.143),
          (.2,.166,.126),(.352,.218,.16),(.464,.254,.159),
          (.528,.188,.149),(.568,.097,.106)],outer,18,True,.05,.009)
    band(.019,.183,.151,rubber,.076)
    box(0,.057,.147,.094,.061,.021,iron)
    tube((0,.05,.142),(0,.51,.17),.01,rubber)
    for s in [-1,1]:
        for z in [-1,1]:
            tube((s*.174,.477,z*.126),(s*.09,.084,z*.123),.029,rubber,8,.022)
            tube((s*.15,.509,z*.121),(s*.163,.4,z*.127),.037,seam,8)
        box(s*.153,.062,.078,.083,.118,.087,seam,(0,s*.58,0))
        box(s*.164,.089,.099,.087,.028,.06,iron,(0,s*.58,0))

def sleeve(s,outer,hero):
    loft([(-.34,.06,.068),(-.282,.071,.087),(-.24,.066,.075),(-.19,.082,.093),
          (-.141,.089,.089),(-.09,.094,.101),(-.043,.093,.102),
          (.023,.09,.093),(.064,.072,.074),(.084,.045,.047)],outer,14,True,.07,.012)
    band(-.211,.085,.097,rubber,.048)
    band(-.19,.087,.099,tape if hero else iron,.016)
    if hero:
        box(.082*s,-.059,0,.048,.139,.14,seam,(0,0,-s*.12))
        for i in range(3):box(s*.108,-.085+i*.029,0,.009,.013,.09,signal if i==2 else shell,(.32,0,0))
    else:
        for i in range(7):
            a=tau*i/7
            add([(.085*sin(a),-.198,.095*cos(a)),(.09*sin(a+.88),-.194,.093*cos(a+.88)),
                (.105*sin(a+.22),R.uniform(-.42,-.25),.117*cos(a+.25))],[(0,1,2)],outer)

# Rescue runner. The yellow shell, sealed seams and air pack read from behind.
jacket(shell)
band(.486,.197,.17,lining,.049)
band(.524,.188,.167,shell,.041)
for s in [-1,1]:
    box(.102*s,.294,-.148,.052,.45,.049,rubber,(0,0,-s*.24))
    box(.147*s,.441,-.159,.053,.057,.027,tape,(0,0,-s*.24))
    tube((s*.092,.203,-.199),(s*.102,.431,-.198),.034,iron,10)
    for y in [.21,.39]:tube((s*.098,y,-.198),(s*.098,y+.021,-.198),.036,rubber)
    tube((s*.134,.399,-.13),(s*.13,.249,-.179),.011,lining)
    tube((s*.13,.249,-.179),(s*.083,.178,-.194),.011,lining)
    box(s*.149,.179,-.062,.044,.079,.142,rubber)
loft([(.117,.081,.046,0,-.161),(.172,.125,.076,0,-.171),(.391,.126,.089,0,-.172),
      (.47,.091,.053,0,-.163)],rubber,8,False,pi/8)
box(0,.303,-.241,.137,.303,.043,ceramic)
box(0,.31,-.265,.114,.267,.022,black)
for i in range(5):
    box(0,.291+i*.031,-.279,.078,.016,.012,signal)
for i in [-1,1]:
    box(.027*i,.192,-.279,.069,.017,.009,shell,(0,0,-i*.54))
    box(.068*i,.309,-.258,.008,.234,.015,iron)
tube((-.087,.436,-.19),(-.105,.741,-.23),.007,black,8,.004)
node('chest')
# Storm hood with rolled lower edge, crown seam and wraparound visor.
ball(0,.118,-.016,.132,.16,.137,rubber,16)
panel([(-.062,.175,.177,-.043,.48),(.002,.146,.163,-.032,.8),(.056,.161,.166,-.018,.83),
       (.15,.158,.171,-.006,.86),(.233,.154,.191,.004,.67),
       (.293,.134,.178,.008,.36),(.328,.093,.141,0,.12),(.345,.052,.078,0,0),
       (.35,.001,.004,0,0)],shell,22)
for s in [-1,1]:
    path=[(s*.047,-.04,-.209),(s*.063,.045,-.167),(s*.06,.144,-.163),
          (s*.057,.225,-.176),(s*.045,.293,-.161),(s*.03,.326,-.132),(s*.027,.345,-.064)]
    for p,q in zip(path,path[1:]):tube(p,q,.004,lining,6)
    tube((s*.121,.125,.01),(s*.168,.125,.01),.063,rubber,14)
    tube((s*.163,.125,.01),(s*.175,.125,.01),.044,ceramic,14)
    tube((s*.174,.125,.01),(s*.177,.125,.01),.026,signal,12)
    box(.048*s,.114,-.179,.072,.012,.011,tape,(0,-s*.31,s*.12))
ball(0,.144,.071,.127,.072,.086,glass,16)
box(0,.136,.151,.148,.012,.01,signal)
node('skull')
for s,side in [(-1,'L'),(1,'R')]:
    hem(s,True)
    node('coat'+side)
    sleeve(s,shell,True)
    node('upper'+side)
    loft([(-.32,.052,.061),(-.205,.063,.07),(-.178,.058,.068),
          (-.129,.076,.081),(-.075,.068,.085),(.034,.063,.068)],shell,12,True,.06,.011)
    band(-.303,.07,.076,rubber,.161)
    band(-.244,.074,.082,ceramic,.071)
    band(-.194,.076,.085,signal,.009)
    ball(0,-.33,0,.063,.081,.067,black)
    node('arm'+side)
    legs(s,side,True)
export('survivor')

# Hantu. The face sits behind a chipped hard mask with a split jaw.
jacket(cloth)
loft([(.449,.101,.121),(.531,.112,.118,0,.031),(.641,.091,.089,0,.096)],seam,11,True)
for s in [-1,1]:
    for i in range(4):
        y=.424-i*.054
        tube((s*.02,y-.029,.165),(s*(.17-.009*i),y+.034,.116),
             .022,ceramic if i%2 else iron,6,.013)
    tube((s*.119,.501,.133),(s*.01,.361,.179),.015,ember,6,.004)
    tube((s*.085,.491,.147),(s*.198,.458,.094),.011,ember,5,.004)
    for i in range(3):
        tube((s*(.076+i*.06),.491,-.104),(s*(.169+i*.054),.659-i*.034,-.197),.032,rubber,6,.003)
ball(0,.326,.174,.031,.067,.016,ember)
node('chest')
loft([(-.052,.061,.057,0,.052),(.023,.092,.099,0,.038),(.106,.124,.113,0,.001),
      (.195,.131,.119),(.262,.101,.096),(.301,.052,.069)],mask,14,True,.01,.005)
for s in [-1,1]:
    ball(.123*s,.119,-.017,.026,.063,.05,iron)
    ball(.054*s,.137,.103,.056,.033,.022,rubber)
    tube((.017*s,.123,.133),(.093*s,.151,.121),.013,ember,7,.009)
    tube((.015*s,.162,.124),(.113*s,.197,.067),.023,iron,6,.033)
    tube((.105*s,.109,.089),(.037*s,.07,.148),.022,ceramic,6,.014)
    tube((.099*s,.081,.083),(.041*s,-.054,.157),.024,iron,5,.008)
    for i in range(3):
        x=s*(.009+i*.018)
        tube((x,.072,.146),(x*1.14,.018+.006*i,.153),.008,steel,6,.004)
        tube((x,-.029,.15),(x,.011-.004*i,.153),.006,cement,6,.003)
box(0,.018,.142,.079,.035,.01,'litd21b13')
tube((0,.159,.116),(0,.078,.158),.021,iron,6,.013)
loft([(.171,.135,.119,0,-.022),(.246,.131,.127,0,-.015),(.301,.085,.082),(.316,.026,.043)],rubber,13,True)
for i in range(16):
    a=tau*i/16+.53
    if cos(a)>.71: continue
    x,z=.132*sin(a),.129*cos(a)-.019
    tube((x,.23,z),(x*1.16,-.061+.21*cos(a)+R.uniform(-.16,.066),z*1.46),.016,rubber,5,.003)
node('skull')
panel([(-.045,.162,.169,-.036,.77),(.075,.171,.18,-.009,.89),(.188,.169,.191,.012,.83),
      (.267,.147,.195,.009,.45),(.326,.112,.134,0,.11),(.354,.011,.018,0,0)],cloth)
node('cowl')
for s,side in [(-1,'L'),(1,'R')]:
    hem(s,False)
    node('coat'+side)
    sleeve(s,cloth,False)
    node('upper'+side)
    loft([(-.343,.037,.049),(-.237,.051,.047),(-.121,.073,.085),(-.046,.063,.069),
          (.029,.051,.052)],seam,10,True,.12,.008)
    tube((s*.054,-.023,.026),(s*.056,-.262,.021),.027,iron,6,.014)
    tube((s*.039,-.076,.069),(s*.011,-.3,.046),.011,ember,6,.004)
    band(-.301,.053,.063,black,.039)
    ball(0,-.359,0,.052,.073,.065,iron)
    for i in range(5):
        z=(i-2)*.025
        x=-s*R.uniform(.005,.039)
        p=(x,-.488+abs(i-2)*.021,z*1.81)
        tube((0,-.368,z),p,.017,ceramic,6,.011)
        tube(p,(x-.049*s,p[1]-.068,p[2]+.007),.013,'ffa467',6,.001)
    node('arm'+side)
    legs(s,side,False)
    # Extra pauldrons for the heavy, swept vanes for the fast variant.
    loft([(-.141,.128,.136),(-.05,.154,.174),(.082,.137,.142),(.135,.071,.103)],iron,9)
    for i in [-1,0,1]:
        tube((s*.106,.057,.071*i),(s*.201,.185,.13*i),.039,seam,6,.002)
    band(-.089,.16,.18,'litff740a',.016)
    node('plate'+side)
    for i in range(3):
        tube((s*.054,.027-i*.034,-.031),(s*(.112+i*.035),.24-i*.08,-.37),
             .046,lining,6,.002)
    node('fin'+side)
export('hantu')
