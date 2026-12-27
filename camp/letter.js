/* INTO 유학 — 미성년자 여행 동의서 · 의료 위임장 (한글 1장 + 영문 1장)
 * 캠프 신청서 · 동의서 서명(학부모 사본)과 관리자 화면(인쇄)에서 같이 씁니다.
 * o = { child, dob, passport, program, start, end, chaperone, guardian, address, phone, contact,
 *       father:{name, sig}, mother:{name, sig}, reason, signedAt, signedIso, asOf,
 *       accompany:'father'|'mother' (부모 한 분이 같이 감 → 같이 가지 않는 분만 서명), accompanyName,
 *       childKo (한글 이름), agree:{at, via:'camp'|'sign', by} (개인정보 · 환불 규정 동의 기록 — 없으면 종이 서명용) }
 * 인쇄하면 언제나 1쪽 한글본 · 2쪽 영문본 · 3쪽 입소·환불 규정 동의 확인서 — 내용이 길어지면 글자를 줄여 한 장에 맞춥니다.
 */
(function(){
  // 인투유학 로고 (camp/into-logo.png를 그대로 넣음 — 인쇄 · PDF 저장 때 바로 보이도록)
  const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAtAAAADGCAMAAADMmUcBAAABCGlDQ1BJQ0MgUHJvZmlsZQAAeJxjYGA8wQAELAYMDLl5JUVB7k4KEZFRCuwPGBiBEAwSk4sLGHADoKpv1yBqL+viUYcLcKakFicD6Q9ArFIEtBxopAiQLZIOYWuA2EkQtg2IXV5SUAJkB4DYRSFBzkB2CpCtkY7ETkJiJxcUgdT3ANk2uTmlyQh3M/Ck5oUGA2kOIJZhKGYIYnBncAL5H6IkfxEDg8VXBgbmCQixpJkMDNtbGRgkbiHEVBYwMPC3MDBsO48QQ4RJQWJRIliIBYiZ0tIYGD4tZ2DgjWRgEL7AwMAVDQsIHG5TALvNnSEfCNMZchhSgSKeDHkMyQx6QJYRgwGDIYMZAKbWPz9HbOBQAAABgFBMVEUcUmsvL3kZntUuLgAGH1MhFrAActAimaoLsthVAABVVQBVVVX/AP8IL5R/AP8AAAAAR5gCOYkCNHQDLGUEJVkDPHwATKIAAP8AVKkKt9gAAH4EM4wAVVUAf38CNY0DNIwCNowCRZMDNY0CNo0CNpACNHMARpgAAFUBRZQCR5ABR5gDNXMBR5gCRpUFKFYFNXMFJ1kAUKcGKm4CNHQDNXUEJVgDLGUDLGYAPj4DNHMEKmYFK2YEJFgEJFcEJFgEJVgASKUDKo4A//8DLGcLweQFHFYBV5QDLo4Af/8DLGgDOaIJR3gCKaoASaEBPboAS6EJttcAVX0Kt9cKveEAqv8AAD0BSaEASqAAAKsDHXkLtdULtdYJt9gKtdcGQnwASKMAqqoIt9cJOFcELowBSaAAv78Iqs8DHlP/AAAGHj0OHZcNNF4Duu8VGqgOJzUEOqcFQX0AZpkqKqo3Nzd/AAAKHmQDL44AM8wAVf8AfwAIrtUAzMwKwd4A/wAnJycqKlVowq7FAAAAgHRSTlMIBxMFZR4FCkwDAwMBlwIA/fv8/P0I/gED/gKHAwLOMG9NTbERj9ADshRwrY4vEjEw/hFwUdLQrQTRUjFMrZBvGA8Bkf4MECYCbP8SCm0G0s0Gr/4DBE6OAwgyTm2TLi0DFAtNrwUQJwEJCi0PCQsnTQUGBAIlaAUDAjoF/gEGCUjbECYAADP8SURBVHja7Z2HY9tIlua1szncFYMKgEGQYIBIkRJFiQoWLcuy5CA529222+7kbk93T7iJO7O7t7fpX79KAApAVaFAghQl47WbYgIJAj88fPXeq4cVUFhhczWT2TTLQmRWpiVWig1+7cxGFtyzbODjxINlWrbdo0/5S1nEbA7D4AMtxwrNdkDwkQC/wBbwF+a/JPg48tDhH9pW9NXIkjpHiHihAujCsFnc4ZDXZzrk9t88YtBj+GX5hPf/2qzV2iDLMgXQ187GLrLn5G6t0+m0Qa3RabTBO/vpKfrv6VOIoAUueqUG3Uaj0fEQMCaw3XatVmu2PfyqA9pomY7LUHLP3Ta2n+Mb9OCUvoze+hS/cEre5OHXILBM9pqJn6p10DeUiaFv6jTdcDXxkm5kxf/6f6Elm3hBelDZ4Bwt97gRuGLypPnuKbXnJnpXHTTx140D6Augr52rbWN8mtjnOoilxzWAqaitMK6QdQAEzcfozpi81QU9GxEavHoObPa6i3jBFi5KDR0j9GVCXLkN+0jqNvFdDwSL9sxmOWmUdAxrB0P+F/yq/zNe3Q7gzhAuORL4X9cp+wcIutNwgQc6+OtgAfQ1B7qGyCJAo3v4ttkPoWr8E3sTdCnQENR46FwwBk16h8BlCYAu80CTL6ZA47MBvnPOnkhYY0zQMynQT+NAlzu2Bzx0+mgQ88nF1qmZ4H10VQjQ+M44OAwKoK8/0OU40J5J33TKgKaPuNd7PNCm2Xgcef1xDOhau9lstglYrg/cOfAYjR3fGJ4u0esioH9NgPYds+BYMMHTAuhPGWiPA9rjwICQAjtmQDP2as0moQPplQjQSIQH3rKDAXWjQPOEhUCfkq96z69bjfpzK9AxjTEXuwBPyRKu+1QO9GkB9KcMNAyBrgEyrCNSueEyOj0GNFmicY4X/1dy958jkoOaRz8GW52i2WjUvBhznu/Mz5kzrbXZcBINKJsNDaDxOzwp0B5lvs3MQ8PXAuhPBWjb9HigQYiRrzB8oJsMNAs6dAD4+yjQpmnaENKP8Wzb9jX3404cvdM28/LnIKrLubfwa/Le7tnMTOrTySCzyYx+hP+ozYDucD/XLoD+VIBGY693PNCvEK+WJQSacHOOY2XQrHGMhx7afM4iDh7+hmAQSYFu1LA1aJSDqZVzYHsNEc9t/zMbsQAGCIEOI5DRKIfvoR30QxxsBdCfENDjMYxIDkvuoRkT6BCAPslRoN8BP67XaHrAHkc9NBflOG3XmIc2T8FzJsk50VBzwZgH2g3tlAO6D71T9DaXSXocrvZOPcsHmlNCBdCfDND+GV8AtMd0QcRDkwAxNEVAW2Ac6odG2x/eNZsuAaxpn0Jo07BdIxiuMeUd6N226wJeMcdhr4FfU4HsoTVBK3vaDt/RaWLXb727XkDb0IKFicziCngCoDtyoB+wQF0EaNdBw8jnoBaV1fRD3Yh6SEQ5wiBI8EYPHTRYiDR5o0+0cbpGBPRTTiB7zZhg6eAcphRoND5lSaDCQ187D91MBXr83GomBoV02EhdLOSBtr2m75t9yN5RnWzZ54koh3+nXZbY4w7+VBHQv6WJlXcmcIUDSnQgyYDGB4J5tYC2QbtWmMya70KiG3Sny4FGJ2gQAZpi2TwFPapaO4AD2vbzHLWPAFK/2ZTGob1mh2YK5UDTVbETQRAfaPRqjWPYC5XH4+Z1AhrS+oHChF6v/D5w0Ay/9nm7/XMZ0LYdAZpBEdQRtXmgWdQZSWcTjedgs/y4AQOg4ymQIMrhuWqgAfjT2OMN/o/1W+q/x37SvFE7p4LHH1wqPPRj/8mVq3QqbRToSqzxa7aZLoKImo+v2ENHNHSMyw6ISA4T3G2Ua16QYMFBBzZmNF+54aCvjUMVT70xcTznlkeDF+fnLm/ooSfdx20ks9vAMWm0GVfxQc/yIGG6gcuspEB3au2rp6G9YvQntdNg/wapDteCpxKgEWsRDw0jo76aZ3qRQaEJztskYEHpdV0PPj09OjqC4v3k4vHf2ATtoIbDN/yoFr6vnTAavsMxQr7QlJ2icaRDBvRW8EQxKLyOQ0ImKt9rxqHtehBVaHTaAEQ9NKYGDWAaHPMNv7LZtCmWfCyDPPHUMiUS0T8MPMn51iVHzmnSu6OnxzKgIbyKcWizMKn5m4hg0mESVzexYhNCvHP33PMAl18JPLTXEUhhnIlh1c9Jw6lv8St9P+knBbomVVZ7T4vEyidlDlXDbZcyfJoCtF8P3cNBfnZMWBafMKSTBMdC9jqO7b9RhCWSHPFYTCMEGie6xcC3QUcOdJEp/LSs7if9aCIQagItUy4U6EDGNKKFzejlCxXQbtuNWYcHGjRrTco5PTx86j0V0M8LoD8ls2k1Tw3407AkQJ+ORjUe6PckbgZPkY3RfTh+HwW6RseKwff846jDpnk5wdAvtAYDWik5eOv4AT9mEbkeieWcFx76UxwSIg77NCMoAdoD/BSs02YjYW4E6A6tecOlBxb+36N1RDUgbJnR9IFWl4/ap2Ma62AeukniG2AMgTPGh9ap59EZNR0WqUZPsRhOuJ41UAB9nQ3SmkzTH9RJgB5Dp8kBLSCvnQA6qkzc4DNNK2p9q8lnaxKHCl/MjGeFR1R5MxakTpQ/341XeBRAX2N7R/1uG1isWL4mkxwmyAQ0nZ/SbI9c7ClHI/oqnVmeOKZABGjXi+lo7z2TCm5TqJU7zTELZ9nvbPIrOugOngCAngH9AuhPyExaQIydHJ7l2mjKEivvbV5yeAKgeclhyyatRmZoSYBOyGC2JtF4XyTGDcPf4/FVGgTXRrzQqQD6ett5rUn3LWxD8F9JoN12u9kG0TYGcESNZuv+Gt+FfNjOFocymiKeOaAlGrpDS/jCowQnaWDor0NlLgAaxFOLgJudUAB9/Xx0BDHL6hDukvKAAt2Qhu3YyG7EkEUOPeFuO20hz2GjGUmU4zED9gzSFJALCbpYMCOoG1wRNgM62nombj0K9McC6OsauQsaIOIEieeen3vYK/+cNSwiLRJ7gBZmeGDcJp28HGpsWIfvAe/nyLwwOIajEX5ZRqdTw67RlumedpN0FHNZQrwW+dNm/cXqoF2jQ0DSs9GmuWvPbY/5QeHP8RLR3xcxvGK4QVlYVlIAXZhOQDDRL9F0cjn+oGOGnwhz6BNZAH29JQieyl23rCSQtOeuFXTDjS8Zf4XrfitohCtaNOZMOafqwyw6TKKrY6m/yl8bpwC6sGtqBdCFFUAXVlgBdGGFLT3QU14KprDClg9ok42CLVgvNmNhmv7PnOWaWPME2iQJ+Sd9yGLjBdSFqQwREmfYrFsZL9k2R6DRivRbm91SqdRdH3y4wE8JooqFFRahpv/wISkxvWv1ny+Vh7ZAf9A1qO0YRnezNSTH3DWBuk5TAGHvOGLFSWhqqYFwWV9f73aRBzRK+H90t4ue2WxZM+4UMxegbdB6sYPXjBrGuoSgJpNrLpLnlkuTagVKS+KZQWsHmZGwnVIf5LyXpgG6DgZGiDM56IinLq0PhvDyJDXSZFbsQro2OZAzVwgMh61WazAYPNvEhu4M0OPhsHDR0wNNHHMMGnwzBJpb9cnwbav1DO+LyE6B8QMiO9BoOPgFv2bMQ1Oqje76sw8PKdT2AjdZnTv5wD4zKHw5/fy40vWdyQ41+iB/b7LgA96mRzxWT/XI6QudzOrkjI5frNu5/0qIPDTdhAgThrVhZAEaHxLcDmH7ZMfYWY/PmlmZ4nAb7JRkRtb6RSCpLxZBgB8/7H94iw5fLNXYyiCZtvnFoPWh71Co65pAPykZop+GgI4fo3Vi0eKbmRo9C63umz3dOcLG4YR6Nv8A81SOFni2Q31eYpsOgaUJnRFx7sx/GuvxAyIz0HUwNEpKI+oDSeq7zDfO2zdjCIetL150ifCJKjXysPQCaaE+Qd+cBeghsK+aV7bDmrn6Xaak0DFPBmi84afweRwrq34/jLXlM8jHPtCQbdPsQPMfsA4uZgT6rN81SilI+0fP5vAuGyfOTZ2hT37e2mQRF/nKoHMKghqICnsFR6wu0N4Q2QeMCbEBtc2pbRBYi7dhaDAbzEyCDVubm+tdtiXoeVswQNsJNiI6sw1adN/h85+ZA9DivWMYUwFtlPw9hICeUUMzMVPSMLztgnEinIekxmfF4RcvDKOkWiODHWA7pXUciIFmTkCzjcwhEQEjKvkkFkVKcM83tg4DYOmeuIgT6bcGmGR/rfgBmdwR0TVAXCOs+9RTmzN7aMnXtbIBbSQ99IxRDhOs72gCzeQHOt5bw3d5bJfk6BS0fijtGDpnC4bei2fkumRqoL+VAl2PbuRN1WCilJ/hA5Z83s6m1v43iffov93slmJnLn9EJlhH/zkjutl++IJAXbeWAuhS3kDboF8yjGx7Cx/tL+hmQdslt3Ei2hDDdWPHKGnJHzbGRjbwgHK8kwVoQ8CxMR+g/f1naUgNHHkcrJcE+0kEdOy5GObYfnjb11JrOkAbvJudGejSrED74ZOse4SkXtgJ7CKXaiYI+pvI/Rvp6MS14osWUMWKZvLQcwZ6Jx1ofN7qv10vSUZhWYFm4YTSD6138lObmYjtxOI0UHYuM1pQHiHixqRwXh6ayvup9hZZjIUbZk+9XIC3adpZviKbfQUXGYBe3ykt1tD+s1PPW308qjBy/mKs1u4CMK3wCBRwfL2Guu5r+YDmoX4+4/DZNNl6TLcmxoshgHkAbSwa6G7agBadt0o7c1kthPQAAqFifEiCMc8GvD1DFj5aTyQJmW0OJEYDPP0UoEvdHICe8XRKxoks9QKmUx9oo27uzAA0Woe3UqJVUY569CRxCUB7qmylBZxnJWNuK4WQbgmcNI0yx0IzsYiPnh4kio2P6xj+IFgOdC8HoPM4gSFJzcaJ2f20eWZiTWaUSlOfKxSjEQx0aWmBVqXfLTD8YWd+q2RI1JoVK+3J03ygpdx17VmBfmvkdrxj9fEBZBdmYTHJLFpRFtK3JKnQBND15fLQSIa9NTRyXrOuQUKt4WjP/IHelABdnw1omfuaGupSd9DPiDS3Aaf30CRJZc8EtH0JQJfuyoA27flwZRixArnEuY3AZsTSePmsSRCmRN9RmouHBuBu3j7AKA1eZSHaIZHDWYE28OlbGI9ebqAfyoC2cRDRyOdLSiUVnsYg6qOl3jMH82uP5EDPqKHxeTb/WFW3pV/2Y4O7OTkiSdpNG2hzmTS0Mm2pRXAaxxGirQVFe9KBntVDQxovy3vFB9qlxnkOxVrAmQno7tJo6NhpP7snnmHDzRdoc85Ay4JaM6t/0170qBTh8VAgOpbbQz8BpiSBm2c0Q2NEXV8SoL2Zi5P68/FLmmU35sMcv15YvKYNNDC7S5JYsc1+Ri8TrajI7K3RmSJ0BZcNtDnboPBiXglfrcpI5XSZYKAY1mamStLkTFp9oP/vi8RMuXkDnahnlwUQ9RXxzK4AAV26wkDnenaLncY0emhbSq9I63jx5ItNPBcrNQxiPBMlvlpLC7S4OIlbY0M92MtxXfuBRrziHroOPsxp5bt9W+doUqZRfxh8COfG/gOeqtFV7cSdLjCnB/rfusaCNYe4fDQtw2MIo5ZGIuucaU02A/dzxYEG4I/zko7pooPsOlkwyeg+C2YNWUED+oetddUxMBRkciVAG1GgTXBXBrQxLxNGGjXPmZGaCjqRkLvtit6ldtE+SVdccuDE85wKBhIjVkEMWqoEjdIALV6HFjcL36yTNh2tF0aGWPTsQBsRRHLbOsheDASV3HXwQ4pIppDimYIDMgnWw00euN9teeSZ4XBI5tB2tTJWgfu56kBD5Wl/JmunuGgo90W4IhQILzpjnQFPmsoyuolcciagxUcJSaWdsTL1/sOI9T/cTbEPDyOL9Ou07r0ujzuluWY8t2KYoZkckWppo8iuvRAPbc8daLwB5wB0uVwuicfwOiF8ZYUzOkq+kOqURKeTvIBelKUUQBol1lACz397Dq163U72SWPXIq7jY8efzUwmcakH8Smw5QJ0ff4aGswlQ4Z4LpdhSsLQ6xpSLhUM2dJhk7GTEO76QMsO7Gixgxk1O91iS+iMKxQ404YkmfrGmGwAMtxUaw54+UAnkJEDfWZOHwuezkOXUzSHIy31Qwgpz6jyzMNO4qygD7RVknpoa3EeGvS7iqhIf+rJ9jbu9zDs6siBwdyA3kyrtkNA2zpA18/Qbn79+mwhkejgsrmlmpIE6Rcb3bQ+vtLzcrLcZ3agjUUCrSroRSuS2oZE+dkWgOuKMCvdcvPLTPBA18RvaBAP7ffmkwF99h26+Q2muS5gWr4npwzfl4ncwLcNpeSQVpRpEFT/Y1c4cjeMDzERnQPQz8jJOCIzzKTykD+VMdGliBXP2t4HbdZ1hYhm28NjfZ1as1nb7xTFekW5w2E/WI+aVEOne2i0mt9//dnLl9989T1++Pp1PUsgH42pS4Z+YC+gmdhzVR2prBpIUfbOBUieicuFjbeJevWZgW4tsE0plFYj4yzMzOvhKGIorcWdiOQ6nV58HFutVvPAfwmAPgM/fXPj/v0bn9+/ceOzr7/8JX7qNa+o08bVLb9nTwa1wUwloqV1UcYX6VtWemZOePfsQCfqKFrwFew/xKHdJ/2gua9vT/pPnjyB/GP/Br9Abp5ACF89ga/6fJeKV5nHhMM8gINyhRxuOSvegpXrtOG9Inc8wdWZ4Stk1quxJ2676tSDZaiHRq6P3pZL9H/yj7M94CSB/g789BKhTA1x/fKbv/sNddRnQX3SBxWrO1+QETJtoZiN53JNDbTYJSacbJYIibGZp4c2uETcTDmUkv/Pt9L6K1nMKSVCMJuZZj9N4EqHldELpOHsDU7guF7fJcfv3/BbnbuKvdRDM3rLPtT+Cd4/zSOgrZWkf/7+5ec3OPv8/ufYUf8HddTqCKw/zoIkoPPvv39GPLUU5yTRDThNKbZO12woEeCJ8ghdoIO0pbiwLe9xkqTfugkeyoAemLlEwy+kKlp1xPhNu+t9pKwHpFQsfojjtPvmZm3QclkDX1vefSgEmjnnBEfk7x8AXBHwfP9G3IijJor6jAqrL1SBO+P3aG+zxtDekLS/1HLP2EZyES0b/hjdv5gh/5AoMY4BbfB1H3XNPPxcTDip1wRe6phtXppjXb6xaRi7Neh0NU9JtcGQXiCwLtl7tUBhlMXkYA+9mwAa6eeof+agxo76exK1hepIdDAv+CKEWphHEdiuKuEnzrkbXZ24gNTxdoWJFUPDQ/cXDXQ9U+Lby6c/uzwu2DWloREA6UX/Mlln4EKSBROtRIc55rIUHfR8Mw70Ga+fb4gc9VeY6JRmBrwsNVmjYq/VXI8mUcTr1JG7FdlhlGx6naXsNVHNEU7yinctTAJdWmKgu7+ad6C7C2U4t1Jzh77u5YUxjlk0R2jL2mKgpaf1AOhBDOgL8JvPFDwTRf0VUR3vXqgqaLv9uJ6i3bfbtW4iUMdZpUJEtCmPvOkN6zIpcAHQsjxBNGpwCUBbogLE/lzHhPgbvAxAm3XwatBVcMwTXSqHEQvKBV5vV9CnhXroNIsDfQF+SuP5xv2X35/RElJV/iTpTEyHpqxaDfkpo4JtJJ238lwC9M4m0KgkC2IkRhxoTxPoWIeVhQPduiygpecAT5TCaHWjypKej8le556K4h28Tp7puCAuIjWBrkWAroMfU3lG9iX4jp2W5UA/E/pM0m90vCk+b1QozwoRLWvYtzPIBHR4a8iA1iKqADrpoS3gbfJRiEBRlEv8vSCkLB5P4Qh3TP9rAh3R0Bfgex2e//Nr8Bp9/l1lGzX5xiS5VBXQGwrJkQPQycjxdQW6+w8L19AW+LYbSAcOWn84x1XtcP9EZHb68T6CmYGug//Q4fnGfQw0zUIrxvjyJpm26SXFPSaZAl2pSEW0TEPrA61VnaQP9MMlAFoR5XgyvygHZbFxFufZDXZsiZfGPsEaTAZER6voskuOM/AzLZ6x5AhEdMaN73PZLAnVM7M9mYgm5RiC1Jz+oDBnoPvLDbSbD9DB9igHiQ3fQye2cOhzg3ye/7iczRDR9SjQ5Uwe+uzsRz2e77/8CZd1YBGtymtvysPJtumqeC6vyRaF0UvP8GG7+gxnzisD9FAM9F1ZTKGdT6aQL3TjR3blUvT6GHXT6wbCQpE60yW6xu/VrECf1cE3ev6ZOmi8HZVAr6s20asGH6mrxGxiS107l1jhUsxGF5gZHE3CQ7/Srce8dKCFpy5nvrUcaCjf4MIRfEnQZmx71GYiuJwsVHOySg4/U3j2nTbPf8cmeNTBD8ppK31VCjv85RWBHUkWDTOFRmJYl2/q+yoBbcoLlvumnYeDbvspjZBoKpKb/Paogz+UsisLlTW8rBq67AP9Wpvnr8B3WiWkKhGNNlEY2hAgLRPRVDSIkO5rqEVp3fAPyQL/ZQW6Lv5dU+i+DED/e6MUpPQ4yRGfMGfS5HSOQCN/a2WTHGUmOc7AV5/r6o0fg90+VNaGKgZqNoBy94xsTQK0lCCtqzfW/7yuXT56lYBWzFhBxHmz6g08hJfJYZdbIQeNCPM2rvRSE2jqoetn39/4PCPPIK3LXFeJWENKMxbRMGuBv0aYQxoNEBX4LyvQdqYwMSG67szCM9oTA7nT5QOsVt4KGttesMEdUEsmLkjughRMVOgjtAAG+jvwtZ7g+H88z2kN1VygKG5dE4sNZvISUgnQ3fSZoPIeNa2rArS417m81KJEU27mtPOw8CWWoRzTUieyPk8aufPMTfdwEDIcyYkSoEpwBKyQCmhNnl9rEcLKy1V1oHsVlcmy3/JS86FeVzytZZcWaEmyylQ2Luq4+Merp4MIQxt4FzxvdUvKLIau4uCUdyTFnRLZazwFcg9driTZHuEpWK/BV/f1xoM/ap/q1EEjE0Al0BvSMIesF0HqJbAt+do+TLYxmBVo0s4Xd/TdXM/LNtebqgL8aGouqJnAN512n01ywrP00kCuO5Y/ccptNpTAudxYxxJky7g0d6PTabaRjdzRt9+Ovh2OXNdtoce1TqOR9LoVqiDQbXCupkDTGC97nT3eoLa2tra7twfxrG+9EMfnX0d5JpP0VEA3PFW9y0ZZRfQ4W41+uos2LcU8ovzDdi2wQKvjhHOYxhP+xubQC1fdtJ264ziR6aiOg1uEBW95CPdqnbLaf0Z2sCUftE2arvdPCi3o7sqdbxCKxkD75RER7TGJz1ZaOQM/e5k+JLz/DThLTvNKEdGOXNDuKoGWlJAq0rzdvqlyPp586vKmoBXYzEBzrNTr+J9Drc66b9hBS7CgIYfkKeQxHUqf/IRnrgck86fxSJUbcpK1dtsdpQTy4GjUbiK/WU7N88WbAknixI023VgOPkGgLeEb/kkQWlQKwRqnjqlzpg+CwB0BWhAZK0+g3TPrdBORVrMrdfAbjYT3Z+D1WYZ4Ed6aTbnTrINRioh2QDa5iESH/OvM54pVbU0LtGI232Jbgfmpj3JJ5VPZfmFdLGpxw0822PlfL2cdHfV74jHhBgQmVLfVsy20s/d8UoOyS1YGwQMtCYmZcQ/9ZbreePnT2UUGf8kGwQqfCSfTiGgoz+YYm2NJmyBc0dDKEDvQB7q/HEAD0G8ECTyNfEUpVpoRKO9sxUP87jVlQI+0cjv2GAcxqD7m3TAP9JrknJ4A+jsNoElRvyiKJoGZDgXkl6XGIloFdBWKiXZUA9HuEDdjsxNzCgApOpeO38wLcNWBpiOyWauBMlpEUZp+riwxQ1QvDG7bLiuHr/CyQgPoRNJi5cf0NOH9r8GZbHgt45lkRhUiWh24uyUtIVUNRDeH1CNDMsqxWI9wr9XNlKLPA2irn+wglI9ZotOQDWn90OJwLkXTuRGgK2HMoqZ9ZI8nAmDLGxzQldyA/s+XZ2embtJVEqdMeGi5iK6i/+9JFk3r3Lo++H10gSdps+mT0wly8dCLNRxCLS/WYGTWHwJ64mc4/DAE5npNG+hfpwItlRwxoF+ne2iJ4ACJUVFEh5Uayl8gE9HVKkL6QBrBvpuWfsBXEsGNLNutAWlxo26dsZk8FeQAdKfdbLbR/5wN6C2y+HNZbSg4Xc4l8aywyl78orownrkjWG9oAm2CpyIWNIBOeugL8H1qhOM7mZ9dl/OMzFOVkK6JaWYmKyF1cu4WLyj4kQO9F49y5H1dIA2T9NC+gJ1FER3RtlGgE0BOPL0UJRSfsSMaWldygNRa6C/PvlPkqKQ4K1uJOiIRXQ3tFjjMNu9kOhM4aKWHdmK1UvFQZSnZFbMcNBYsB4G1EjerI/vcJPFcWa8xJ6IrZV9IsFvsOJ1E7lckGcgcfkeHZ3GmTS/KEQfarP/4zef37ysc9JnGrCZx6N1RlJAqcK5W78mce74X9BAVsGWQHN1SsvlP2Ok1koDmGmfOaOJwKNqgjbzorURHdpESIPynA+2E3+01xPXAe5hGy5Geqm0HZ4w+rskqiafw0Ni+/Pqblzfu3xeK6a/M7+QlmV0F0OXGWHVYbsSGghGgDx5I02I5lgQNJBcalrz9DzGgT7vR5hLx7HO0niEv64ijofWcfHSlwocq/NoJLt1RrjkiFGTFDBssOWnbJN9OM+4k/YmzotRB78kGVHvTAU2SJn/75defCaH+XuqhwQVtclqWTVEfyXMrDtiVumds23IX3cqL564nymE5iS/wOf1D7IwDQ6DL5UQdRb7TN3jJIbZekEHWVcLBP66XRFBoLJzviZ/aBcLTmkwSlCuTtb3RyJKl2tu7G5NKOa2QOKOH9nfr//7ZV8RT39dSHDSiL224oOyChNbwlpxmZI8kIjpP0SGeAuKAdimpjfFtfG6Y1Q17DgbNJ/jWfXMhuiHteAJAM6O6iBW6Vcqq+fgEz8aeZKPtKatzKhNaEbe2ywzf39iYKBPGXBpQCnRFBDSSDs8Gw7+lT/z0PZYfN3xPTfvKSDehK43n06iLYq7fWAn0TalzN+1+PtEFSbGJ76HLXCMrKozjQDsNv/vPInMaDVte+wm+7WhBHBRiBrM+glK2aDVF3NuujcG7rImFxIeUdd+6EThTuYceJ4FGshRftLq72Rr6y3/5FYEa2Wc/nikHqF0Zz3itJ6fy7Lfpi+iq2MaKw2iYB9GyvA8GulxKtGNLAm2CzqLTGWqgSX1WexJTw1z6Lqwj1mYqQuLGCEjH+eakkruFZ/hMkoN1+MZ9NrpfvH34R/bKT199/dlnX/9G2fPCkQX02SaTtxJFimKXpVHEto1EofRb3Tx4vpB9ejsqoAPlsCRA91VFESZw9hqSuFvFv5/BSXI4dxDOlrzx4G7+QIfZiCmAJiVr+HJsvKdOL4tpCTx0MKBQiWgbHFWl7hnZiVREk/kn3WgDS/28hM+zKbtSLgO6nBzZLQnQ6vo1vIp7NcG8u/BfOauDxoX0ay5We4rT5jh3njnFmgnoevTaCsRTrw/INQ/P/uYsJWXpxUY+8VVS2IOJlOfVVSSi1TOquvoIl8uJDq9NFRFtSUvMGND2UgJN68KftDdCbqdxyDzNaD/ueThkrD6Q1so5Az0KT9LZohx18EPiUnsUapDWwSXe0SatWjWyBe4pgF5dHavETk9ZE1oKQw7hJZLKYbii21LUajthH5zErPpLBDqYSNd4lXridBwS3a1NKpJ2a1lgnqzhqXqp16S1TZgzz2uRth9ZgJZMPjXInjdTkpZriTyTVitRGrhTAX1bLqJpjKrdjSTkAogjLTLLsUbb+O86VNXMSIGOe+j6vICuJB5UOKwbOv29TMLf09He2kalUi5PMwjELG9QmIGj0QrBTikJzmoTvqDPkkn0iScA+kLRBWlTXaJ9AVyFf5Z3QWIiOs4x1hqrzO6ov9lESqmWnOnMp5hFAZhSCc9yc8AUkqP87TRNuKcvn+CBroTjkolmwzrTor9yPNrbXSMBX1VDwTBkR16eTNZ291iOz3J0B1S5io5IdxbpmHMijkPLr7hnbCp7WGIRrdpME5Xge3eQ9Muh7WtoRbeWcL/8tCLBxQ4azV8D2wRTAR1LfFo5AF0JcnZBAZBfMcH3BGIek0DZyFAobVv+qWgFjvb2dpXZjMmEdQMYHY2hP3PAydDvsQ438iM6ejqUA+2IMoUCEa3VdhFwTcckQw/FhTQPwT0V0KvbaQLeRCs23OyGl4kr8eEJgXMukx4VKQ5HrqETQGctQq4IHlVSnuKy0hToDZCxaYxtRSve/vQ/HyEcRQ3C8dbHv+e3rZOJZebdHmzkxzPUigoe2CKgoaqVaFc5aRd3JFBJtFvK7LcS6NuKwF1QqwXAaXuzG+YrS9KZoeXGwAUgveJcDvS3MwJdSaJbifEaCUoIh3Pq9KuCNtxJACq6IRCKLdKOxp6yeRhaLJ9o9ORWbAAFwaMsQJvKKmNlExec81QNOdZUDnEsQdkX0baO+8EzZ75tdsRd4/3xYqNGRje2xgSK/Dx0pcyFfitc+U9QE8RFhXXHbcli5GnI83uABGaaIAczEQ45ZAzXtuIBgZiHrsrb46+kTz5N6e1pTVS7YqL0sjdVQO+/0RyMkNWDbrvZ8TtLcVHbRqfWarv0jVod7R3g6gLdLM2rAklxkKwtuEdCRn0DvN0Zkd44SsrCeJSj6v9JpCtW/JlNCs0xVu//jbL2YDUuok9UQKeL6DDiAdk7/wz7LrI2MXQH+kFbC+qeqOVAfxufSOeG8wZ3m7u7u7hjCx5WrfGGy8zQYGtjbYM3+tRa4in/bWsx2w1sBMwlBhqjCPdmkNK4XqQnCADsVkREJ1N3KxpFxsph4WFK4eCuqvP5torn1RNlJDoxPLUs4QQ2NNK37Ex7RNNDFyZPvo+yuekqK1O7eWssTrBbnIauhjdVGdDqqXq1NBGtspvKBkr7KqCPpxj+mGxmBG7NEek/OA+gTTyGSuukUU+YXU83+efZy480wWV0ay0L1JONtVtkmFMX75RHkb4AyJRAA/Mfu5lbbft79VC53tVTVQOl4+qqlOfV1a3LcTBucmxH/hYeWl9KOzSMffTo0VpKFf9ksnFv99YRCYb1ZKFCfoITHxhD/tIWAq1uJdpWuWhLOpkgVUQ7SESvKmwb2JcB9KgiLB8sJEdGpv2RHYl639rb3V27F4wJ0L1HCOOj0SgYoR0qWh5gD42dcjUy+bSiArql6CTaAcqi8r2UGhOoGhWqgD5Jj0TPBejIpLrQSy8f0KxLL9ZXSenj9/BNWhCsc1Qm0zz0K/13qYc5ONVop6OfKqQccGtyQBGmSDOsIxVMEckBoKpuTaU50vrx31QV3KmBvpM+KjSjlqOHrsTzeqpzTWEpAxt6FJDmfKTVnxUcWrof8uDjeIw8/RGy0dGI3B6NkwG4lQCMdVmjuvglFpNBM0WUJmUy1bES6P1fpiWmtJ/NEC2RjHL5CyREuifSASge6aEBKWtYrjagfDWS8Ah6pcc9MP6ZcI/a7i7+n5t+upYIHsYjieLgYCxUGPzd3eXihtT2buH/bu2NnOU6eFaCVMxAPgu/1FFhoujHz7ogSX5zD/xiVW1po8Lx2OtD+ARCz/PQTn7iwSe/BHMCurJsHtrJuV5zShsvLC5ODvUeM6eHfYcc6ETr5WgKDCr2pWzD+sr9ngxoBxynAq1AyFnDLecb0bxgY7IBZ9vCdfB/pEAzvbbHeaq402M22UjYhDPFu6IPRakVll/xLhfoalV9JetL9tDRawAlQrBNZSd2cT/+oAuSLXPQJyk8q8Mcst5X7mxbOB3oj5XYjGruGpCxEvlKpVKeC07lXTCex7zUrFRHJ0ITcXQIDw/J4JEWiczBSzvoG5ARES4Fus63Ek1UKHRU6yXqx88HC8XHcA/cWZ0BaDMBtF/4M5ov0DaAy3Cm3wUflwBoRPRe5lAUGYLYdjJlZOeQRVoJo28DhYcuKxoSxNt6JYA+ES1ra/CcArRkjoc7W3TNVgBtg0w9VeYL9GV6aBI3o6qDA3p8a/fRo917vt3k7YBZcCercZ/FPv8Rsm2Fhx6pmruq4hyCXRxrJepMx7NqUGhHL+vBET0z0OpBobMcQK8hoNcuj+cwuRF0Pj6U1Sxz/ThpdqSqaF+hfI29HnwW7rBlyzQ0bSUqK5JXT57nRLRgFQStRPV43v+zEuiglNhPgFRYQs+ZL9B7ywE0zAx0NVlPrC4W0rBK0IUQgt3qwu1YPiikTRClbdpUmFjgnrJRXUI56PGsTKzQmQXlSqI4vux+EkBvTAE0x2qaL50CaCc+pW4Rtm8rgG6VJBe7w+So6srxRa1Um+BRAjEtnpWTsCh3/rVyeaBHnwjQFpiq7LgaRtyUWkLTKo/CyxdfBtBbUqBtcg0gcR9RPHv+t6qquSPl9ojWgdrA1uN59YGSO1fKnTPPQeESAX0zl5EdJ2qnA/oyPXRCzq7wcYNGSdZ1Ud0zBoDeRHV8r36MvPmNJs/KUg6pIy3vfSIe2lF46KoWzwGUU/lmAdCVxQMt99CySZ8+J2vKZOGaYpNEuiChwdyxHs/7Y3OaDPWsQJuy6zZP4DIBPUErc1MObjWLlpiBZw5oO5giuhySg14EXdHC3VNW91VkXRdX0R++C5IuzynV0PKSi72Zp0VDODrC3SpI3c8uuiW9K8b2MpVQbESG4oE6ZgKZ1VkGz6ZiOQvQzqUAvbpKbhVAg7ALkrBzzJ66I0FF0qOOONvQP/9Kl2d1bzsFV3tgrgVglwJ0ciSXiHLMQuUMFsah5wk0oRdT4d8GbKmANv0uSOIWwhtA1Vv3ZkXioPmvtcEDXZ7TZsjOE2hcMFCv17lid1waal4m0NW4mMBA3+NzdtVLskUAvcoBzT1IAxrSRhN8y/KIQRVe91QeOgjAZeD5DQCFh5ar4w0wxpm56qXb7flLDkLyajV0zRxaYwXQNhhGLyqTKB9Q9uOX0hwGLLZ0ef6rNJ4/SaA5tVu5R4CuLgPQvemBpkOsqAMmD30Q+H60EfNfUGpo8KQR9NYWjkNUF7VSAr3/O3wm39rPyz9fKtBH+eliVYyNBYjDwR4NSARAP1A02F6gBWP3KYAOfC4/zMtmSqAvwEaidaDmlI168tdEvvcXwH6TXv+cocPMpQFt6wEtYrUafewHgLPk7PxXKo8o0EFTrEsT0bMAXeVFhAbQAn+tBNoirUTV9QNSvh6JupbzE7hNsJ9DQmUJgN7WorkqfCAa5k2Zcd4CRwcHB9WDg8rBJNuyswfrSE6jerC/v3/8gCtw57VEXFFUk0Rm9cY62eSVWDq5nNbXS9I8oeeLaGkXpB54s58fz5cHNJipwL8ac9bpWY2g6DIqVFj495d/+Sc4HqN/7GYL/dmSecpbR+i/NJMtfPOI2fbWmH7T+Ff//ffRwEAyLJEcxeVs8Vl6K7Gd1SinlJXjNgo9xahQlvbDHVKP8+P5MoEGu/78vwN/jmCF3pIUXtxRR131TB6RK3ZXTeW7Wcl6MVPOHkm+/l76HrkjHOyFD1L1Q+5Ap18mY4NeRcaOT+ZK89Cr2+gUeVuLZ3vGYMMILGxmvW0DB7sqOIYf4RbzW2M2fWg8Yi0kSJ5x+0h2Fbvdo23fjrbD+77hT8Ift7WFvgF/l6wggDVBMHumDOgjx+4FofVDbqZTeP8jPJEB3dsKekkLG6AcYqBXOXc8L6ecCei99DmdNx8dbdEZkTb/ax6pFT0S0TYaFab9SO0GjZcJNPrlZvbZblLMpjmSHFWdi0w1aEzQhrj3j8RDH6YvWl0IxPpAm+n6kJw3DxDU1FMf0o/r2Vv71SAzKSYVf/z2HbWOPoa6s4SXwkMrXCXfJR+3kYCODOhbvaRFeuubWbvnzAB02LM7M9CHoVpZFUWc+fjcqu/DZz4CUjS0aW/o1BxiZYig3ibRYqeHRfWdtFV7AOhlPLdP5FL6+A24BkBLgiNyD93L+btuSpIYMwC9mg40AGMsmG5TEw448fP4Rf9N2JIiS2i3pwM6VUTHxin3bm+TvbF9M/VQIxklm7z7wfYdIdTHD/JI2C1nC7orBLQ4BHzvMjpnhrY9HdApeV3h4PveCfK5Ve3oBToBkyz4XyXUx/FWBhSvD9C3FgR0df5As0Zd0S6muG1XaE70QeRhXG3xNqWHVotodflIWr0+pyYo0++j6uN4nGWnXUGgq5cLdAbJsXQeujethxZ2QVLCrB+fiRbs+476NnPU+yd51QiN4BZtFUXaRR3SvlSHYWTKsTNaz19wlstByD30aK5A84U/2T109coDLblk5yyuWV6xz2Ikvzi5c7L9BuQF9BiAwkOL6n90rogglxx3rqqHHmWb3a4PtDAFaPZ6wTpnBPqWBOh7aymGu0ltoNsN0ldqg/zdQDfkKXwn+EefukmuoYBsbW/6pkyLBPpA5KFF/VE+AaABeDLR9s7ZPLT0avR277CX+WTOeehqZTGGr+jh5A907lEO+0DiaWYC+viKAp2cHD+72JjHNYB4oKs6dfF5lFfenL6d+gKB7hVAy7VpHlpjugtpTq2hYxf+YvNLcwH64L+vgoa29xNVQPSvHtDSVO+lAn17mvLReOCumifO011IU62h2RwOrryyGl/rSi61v7797ip4aHt/+mtNXzmgt9KARsOejfnwrG7tNQ3Q4TSORc3Z35r6cheLlByzAV29ZkCz/sep03BXL1dEc0AvcO7zeA5A31oyoK+bhyYpAKV4nhroOznuOgR0Dn1/pp5At8weGhRAxxYeKSTHLKV+xzleAQwPChc/I/RoZqBXE7OT8gf6eB5A37myQKOl71VyFhs6l2nL+hMvYxJ/Hh46Ns8OfeYSAf3mGnpotPHfT+ZD9G3wJkegq1fZQ4dc384f6NUC6NjGHx9U8vXN/mnLudpAT++h8SR/ccZiqYDuXbs4NCP66GAOPIddSHMItgqajy030HIhsFRA375+Gpp8wL8c5I5zroG7AugCaNoeQwto9Mu37uXPc47Z70UAvRprA4Tba5tT75I71Xkf5H6u91MC+oEm0PinH92M9HjOR0Qf5gb09tx5jvcjrqquBJoaZlwU0LYU6F98ykCTAuXtk+ODXNs4HV8pDZ1oJbj6uxl2yeUD/S86QG9fLaB7+kDjvkAAbG2f3MzPSe8/yG+3bc1PY8Rnl7GfX93/yysAdO+T8tBmBqCDNnYPbt/Zz4norfx+5NbBjHIicxPB6v4vZwF6dTFAv5nlm+wr5qEVl0aWQ00Ogu18oM4RaDiznliNPFit+q18qpEHnNs+nn5MuzgPLQf6FzMAXb2TezAmB6Crx4qL16s+j+RD3iBJvb88QJu37yA7Pj7eR3aQsOpBlf1L9dD7q+HP2k8Y6YJ8fIy/7PYsu+SEfhz5un3uu7Zy19DBN8V+1ZbOwluJhenSJ5fbHWLrxN/VgeF9cjsedlrR3kys7YCqk9cM8wrzsMOt8Rbt0el36kT3/D/4L3p+izy1tbW9TV/aitv4Pf37gNzmvFN+tfU+9nUP4Jw2xYMH+J//Lfi+No9v0LvxEr7hu8vY6kRoK5mOfdp2YGt69XGcZ98559DpBe0M52m072LPObwyu/Ua2mEvtqfxXkm2Kl/J+rk9ule3b0+lPk4uS4ipGskUsFwjW5kGDqo+Pk6hPrZBgU9hywY0L6mzqY/jgufClhPo6ST19mWGfgorgNaQ1EHsY19HQRcOurDlBpqoD5JC+l2qpC4ER2FXAWhdSX38wCy2d2FXA2iiPmiuXxbQu7NVbO3CrhLQoaR+kFQf+7eLbV3Y1QM6VB+/us1dGGj/ZKvQz4VdTaAJ1Cygt3375M6dk9vbABTxusKuMNBUfXBjwALnwq460FR9HEI4RXv+wgqb0v4/h19+DCCg/+IAAAAASUVORK5CYII=';
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const dt = d => { if (!d) return null; const t = new Date(String(d).slice(0, 10) + 'T00:00:00'); return isNaN(t) ? null : t; };
  const dayEn = d => { const t = dt(d); return t ? MON[t.getMonth()] + ' ' + t.getDate() + ', ' + t.getFullYear() : (d ? e(d) : '____________'); };
  const dayKo = d => { const t = dt(d); return t ? t.getFullYear() + '년 ' + (t.getMonth() + 1) + '월 ' + t.getDate() + '일' : (d ? e(d) : '______년 ___월 ___일'); };
  const kst = iso => { const t = new Date(iso); return isNaN(t) ? iso : t.toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }); };
  const blank = (v, w) => v ? '<b>' + e(v) + '</b>' : '<span class="bl" style="min-width:' + (w || 160) + 'px"></span>';
  const intl = v => { const d = String(v || '').replace(/\D/g, ''); return /^0\d{9,10}$/.test(d) ? '+82 ' + d.slice(1).replace(/^(\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3') : (v || ''); };
  const US = 'IM America Group Corp dba IM EDU · Texas, USA';
  const signedKo = o => {
    if (o.signedIso) { const t = new Date(o.signedIso); if (!isNaN(t)) return t.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }) + ' (한국 시간)'; }
    return o.signedAt || '';
  };
  const signedEn = o => {
    if (o.signedAt) return o.signedAt;
    if (o.signedIso) { const t = new Date(o.signedIso); if (!isNaN(t)) return t.toLocaleString('en-US', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }) + ' (KST)'; }
    return '';
  };

  const T = {
    en: {
      title: 'Consent for Minor Child to Travel', sub: 'and Authorization for Medical Treatment', day: dayEn,
      child: 'Child', dob: 'Date of birth', passport: 'Passport no.', passportTail: ' <small>(Republic of Korea)</small>', program: 'Program', period: 'Travel period',
      h1: '1. Travel Consent',
      p1: 'We, the undersigned, are the parents and legal guardians of the minor child named above. We hereby give our consent for our child to travel from the Republic of Korea to the United States of America to participate in the program named above, organized by INTO Global Education, during the travel period stated above.',
      p2: 'Our child will travel under the supervision of the chaperone designated by INTO Global Education and, while in the United States, will be under the care of the local guardian designated by INTO Global Education. We understand that these persons may be designated or changed by INTO Global Education before or during the program, and our consent extends to the persons so designated.',
      h2: '2. Authorization for Medical Treatment',
      p3: 'During the travel period stated above, we authorize the chaperone, the local guardian, and the staff designated by INTO Global Education to act on our behalf in consenting to any medical, dental, or surgical examination, diagnosis, treatment, or hospital care that a licensed physician or dentist considers necessary or advisable for our child in the event of illness, injury, or emergency, when we cannot be reached in time. We agree to be responsible for the costs of such care, to the extent not covered by insurance.',
      p4: 'We understand that we will be contacted as soon as reasonably possible in any such event.', contact: ' Parent contact: ',
      h3: 'Designated persons', asOf: d => '(as of ' + dayEn(d) + ')',
      chap: 'Chaperone', guard: 'U.S. guardian', addr: 'U.S. address', phone: 'U.S. phone',
      tbc: '<i class="tbc">To be confirmed by INTO Global Education</i>',
      father: 'Father', mother: 'Mother',
      one: r => 'Signed by one parent only. Reason given: ' + e(r),
      foot: s => 'Signed electronically through the INTO Global Education online form' + (s ? ' on ' + e(s) : '') + '.',
      paper: 'Please sign above and return this form to INTO Global Education.',
      lead: '',
      // 부모 한 분이 같이 갈 때 (같이 가지 않는 분이 서명)
      sub1: 'with One Parent', withP: 'Traveling with', rel: { father: 'father', mother: 'mother' },
      p1a: (me, oth, nm) => 'I, the undersigned, am the ' + me + ' and legal guardian of the minor child named above. I hereby give my consent for my child to travel from the Republic of Korea to the United States of America with the child\'s ' + oth + ', ' + nm + ', to participate in the program named above, organized by INTO Global Education, during the travel period stated above.',
      p2a: 'I understand that the accompanying parent will be with our child during the trip, and I authorize the accompanying parent to make any decisions about our child\'s care while in the United States, including consent to medical treatment.',
      p4a: 'I can be reached during the trip if needed.', contactA: ' Contact: ',
      h3a: 'Program contacts in the U.S.'
    },
    ko: {
      title: '미성년 자녀 여행 동의서', sub: '및 의료 행위 위임장', day: dayKo,
      child: '자녀 이름', dob: '생년월일', passport: '여권번호', passportTail: ' <small>(대한민국)</small>', program: '프로그램', period: '여행 기간',
      h1: '1. 여행 동의',
      p1: '아래 서명한 저희는 위 미성년 자녀의 부모이자 법적 보호자입니다. 저희는 자녀가 위 여행 기간 동안 INTO Global Education이 운영하는 위 프로그램에 참가하기 위해 대한민국에서 미국으로 여행하는 것에 동의합니다.',
      p2: '자녀는 INTO Global Education이 지정한 인솔자의 보호 아래 여행하고, 미국에 있는 동안에는 INTO Global Education이 지정한 현지 보호자의 보살핌을 받습니다. 인솔자와 현지 보호자는 프로그램 전이나 도중에 INTO Global Education이 지정하거나 바꿀 수 있음을 이해하며, 저희의 동의는 그렇게 지정된 분께도 똑같이 적용됩니다.',
      h2: '2. 의료 행위 위임',
      p3: '위 여행 기간 중 자녀가 아프거나 다치거나 응급 상황이 생겼는데 저희와 제때 연락이 닿지 않으면, 인솔자 · 현지 보호자 · INTO Global Education이 지정한 직원이 저희를 대신해, 면허가 있는 의사나 치과의사가 필요하다고 판단하는 진찰 · 진단 · 치료 · 수술 · 입원에 동의할 수 있도록 위임합니다. 보험으로 처리되지 않는 치료비는 저희가 부담합니다.',
      p4: '이런 일이 생기면 최대한 빨리 저희에게 연락이 온다는 것을 이해합니다.', contact: ' 부모 연락처: ',
      h3: '지정된 분', asOf: d => '(' + dayKo(d) + ' 기준)',
      chap: '인솔자', guard: '현지 보호자', addr: '미국 주소', phone: '미국 연락처',
      tbc: '<i class="tbc">INTO Global Education이 정해서 알려 드립니다</i>',
      father: '아버지', mother: '어머니',
      one: r => '부모님 중 한 분만 서명했습니다. 사유: ' + e(r),
      foot: s => 'INTO Global Education 온라인 양식으로 전자 서명' + (s ? ' · ' + e(s) : ''),
      paper: '위에 서명하신 뒤 INTO Global Education 담당 선생님께 보내 주세요.',
      sub1: '부모 한 분과 함께 여행', withP: '함께 가는 부모', rel: { father: '아버지', mother: '어머니' },
      p1a: (me, oth, nm) => '아래 서명한 저는 위 미성년 자녀의 ' + me + '이자 법적 보호자입니다. 저는 자녀가 위 여행 기간 동안 INTO Global Education이 운영하는 위 프로그램에 참가하기 위해 자녀의 ' + oth + '(' + nm + ')와 함께 대한민국에서 미국으로 여행하는 것에 동의합니다.',
      p2a: '여행하는 동안 함께 가는 부모가 자녀와 같이 있다는 것을 이해하며, 미국에 있는 동안 자녀의 보살핌에 관한 모든 결정(치료에 대한 동의 포함)을 함께 가는 부모가 내릴 수 있도록 위임합니다.',
      p4a: '여행 중 필요하면 저에게 연락할 수 있습니다.', contactA: ' 연락처: ',
      h3a: '미국 현지 프로그램 연락처',
      lead: '아래 영문 동의서(2쪽)의 한국어 번역본입니다. 두 쪽의 내용이 다를 때에는 영문본을 기준으로 합니다.'
    }
  };

  function body(o, lang){
    const L = T[lang === 'ko' ? 'ko' : 'en'];
    const signed = !!((o.father && (o.father.sig || o.father.signedOn)) || (o.mother && (o.mother.sig || o.mother.signedOn)));
    const sigBox = (role, p) => '<div class="sig"><div class="sl">' + (p && p.sig ? '<img alt="" src="' + e(p.sig) + '">' : p && p.signedOn ? '<span class="son">' + e(lang === 'ko' ? '온라인 전자 서명 완료 · ' + dayKo(kst(p.signedOn)) : 'Signed electronically · ' + dayEn(kst(p.signedOn))) + '</span>' : '') + '</div>' +
      '<div class="sn">' + (p && p.name ? e(p.name) : '&nbsp;') + '</div><div class="sr">' + role + '</div></div>';
    const s = lang === 'ko' ? signedKo(o) : signedEn(o);
    const acc = o.accompany === 'father' || o.accompany === 'mother' ? o.accompany : '';
    const ab = acc === 'father' ? 'mother' : 'father';
    return '<div class="doc ' + (lang === 'ko' ? 'ko' : 'en') + '" lang="' + (lang === 'ko' ? 'ko' : 'en') + '">' +
      HEAD() +
      '<h1>' + L.title + '<br><small>' + (acc ? L.sub1 : L.sub) + '</small></h1>' +
      (L.lead ? '<p class="lead">' + L.lead + '</p>' : '') +
      '<table class="kv">' +
        '<tr><th>' + L.child + '</th><td>' + blank(o.child) + '</td><th>' + L.dob + '</th><td>' + (o.dob ? L.day(o.dob) : blank('')) + '</td></tr>' +
        (o.passport ? '<tr><th>' + L.passport + '</th><td>' + blank(o.passport, 120) + L.passportTail + '</td><th>' + L.program + '</th><td>' + blank(o.program) + '</td></tr>'
                    : '<tr><th>' + L.program + '</th><td colspan="3">' + blank(o.program) + '</td></tr>') +
        '<tr><th>' + L.period + '</th><td colspan="3">' + L.day(o.start) + ' &nbsp;–&nbsp; ' + L.day(o.end) + '</td></tr>' +
        (acc ? '<tr><th>' + L.withP + '</th><td colspan="3">' + blank(o.accompanyName) + ' (' + L.rel[acc] + ')</td></tr>' : '') +
      '</table>' +
      (acc
        ? '<h2>' + L.h1 + '</h2><p>' + L.p1a(L.rel[ab], L.rel[acc], o.accompanyName ? '<b>' + e(o.accompanyName) + '</b>' : blank('')) + '</p><p>' + L.p2a + '</p>' +
          '<p>' + L.p4a + (o.contact ? L.contactA + blank(intl(o.contact)) + (lang === 'ko' ? '' : '.') : '') + '</p>' +
          '<h2>' + L.h3a + (o.asOf ? ' <small>' + L.asOf(o.asOf) + '</small>' : '') + '</h2>'
        : '<h2>' + L.h1 + '</h2><p>' + L.p1 + '</p><p>' + L.p2 + '</p>' +
          '<h2>' + L.h2 + '</h2><p>' + L.p3 + '</p>' +
          '<p>' + L.p4 + (o.contact ? L.contact + blank(intl(o.contact)) + (lang === 'ko' ? '' : '.') : '') + '</p>' +
          '<h2>' + L.h3 + (o.asOf ? ' <small>' + L.asOf(o.asOf) + '</small>' : '') + '</h2>') +
      '<table class="kv">' +
        '<tr><th>' + L.chap + '</th><td colspan="3">' + (o.chaperone ? '<b>' + e(o.chaperone) + '</b>' : L.tbc) + '</td></tr>' +
        '<tr><th>' + L.guard + '</th><td colspan="3">' + (o.guardian ? '<b>' + e(o.guardian) + '</b>' : L.tbc) + '</td></tr>' +
        '<tr><th>' + L.addr + '</th><td colspan="3">' + (o.address ? e(o.address) : L.tbc) + '</td></tr>' +
        '<tr><th>' + L.phone + '</th><td colspan="3">' + (o.phone ? e(o.phone) : L.tbc) + '</td></tr>' +
      '</table>' +
      '<div class="sigs">' + (acc ? sigBox(L[ab], o[ab]) : sigBox(L.father, o.father) + sigBox(L.mother, o.mother)) + '</div>' +
      (o.reason && !acc ? '<p class="note">' + L.one(o.reason) + '</p>' : '') +
      '<p class="foot">' + (signed ? L.foot(s) : L.paper) + '</p>' +
    '</div>';
  }
  // 한글본 + 영문본
  function both(o){ return body(o, 'ko') + body(o, 'en'); }

  // 3쪽: 입소·환불 규정 동의 확인서 (한글)
  const PRIV = {
    camp: [['수집·이용 목적', '캠프 참가 접수와 상담, 항공권·학교 등록·숙소 예약, ESTA 등 출국 서류 준비, 현지 안전 관리와 보호자 연락'],
           ['수집 항목', '학생 성명(한글·영문), 성별, 생년월일, 주소, 연락처, 학년, 여권 사본 / 보호자 성명(한글·영문), 연락처, 관계'],
           ['보유 기간', '캠프 종료 후 1년까지 보관한 뒤 지체 없이 파기합니다. 여권 사본은 캠프가 끝나면 자동으로 파기됩니다.'],
           ['거부할 권리', '동의를 거부하실 수 있으나, 이 경우 캠프 참가 신청이 어렵습니다.']],
    sign: [['수집·이용 목적', '캠프 참가와 출국 서류(여행 동의서·의료 위임장 등) 준비, 현지 안전 관리와 보호자 연락'],
           ['수집 항목', '학생 영문 성명, 생년월일 / 부모님 영문 성명, 서명'],
           ['보유 기간', '캠프 종료 후 1년까지 보관한 뒤 지체 없이 파기합니다. 서명 그림은 캠프가 끝나면 자동으로 파기됩니다.'],
           ['거부할 권리', '동의를 거부하실 수 있으나, 이 경우 동의서를 만들 수 없어 캠프 참가가 어렵습니다.']]
  };
  const REFUND = '<p>캠프 참가비는 학교 등록·숙소·차량·현지 예약 등에 출발 전부터 순차적으로 집행됩니다. 취소 시점에 따라 이미 집행된 비용을 제외하고 환불해 드리며, 기준은 아래와 같습니다.</p>' +
    '<h3>출발 전 취소 환불 기준 (납부하신 캠프비 기준)</h3><table class="kv rf">' +
    [['출발 60일 전까지', '계약금 100만 원 제외 전액 환불'], ['59~30일 전', '70% 환불'], ['29~15일 전', '50% 환불'], ['14일 전 ~ 출발 전일', '30% 환불'], ['당일 취소·미참가', '환불 불가']]
      .map(r => '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>').join('') + '</table>' +
    '<h3>환불 대상에서 제외되는 항목</h3><p>항공사 UM 요금, ESTA 수수료, 여행자보험료, 학교에 이미 송금된 등록비 등 제3자 기관에 납부된 실비는 위 비율과 무관하게 각 기관 규정에 따릅니다. 항공권은 가정에서 예매하시므로 해당 없습니다.</p>' +
    '<h3>부득이한 사유</h3><p>학생 본인의 질병·사고(진단서 제출), 직계가족 사망, ESTA 거부 등 입국 불가, 항공편 결항·천재지변의 경우에는 취소 시점과 관계없이 이미 집행된 실비만 제외하고 환불해 드립니다. (단순 변심, 학원·학교 일정 변경, 다른 프로그램 선택은 해당하지 않습니다.)</p>' +
    '<h3>대체 참가자</h3><p>취소하시는 자리에 다른 학생을 직접 연결해 주시면 시점과 관계없이 계약금 100만 원만 제외하고 전액 환불해 드립니다.</p>' +
    '<h3>캠프 시작 후 중도 귀국</h3><p>학생 건강·가족 사정 등으로 중도 귀국하는 경우 남은 기간의 식비·활동비 실비만 환불되며, 귀국 항공권 변경·UM·공항 송영 등 추가 비용은 별도 부담입니다. 생활 규칙 위반에 따른 귀국 조치 시에는 환불되지 않습니다.</p>' +
    '<h3>취소 절차</h3><p>취소는 카톡 또는 이메일 서면으로만 접수되며, 접수일 기준으로 위 비율을 적용합니다. 환불금은 접수일로부터 14일 이내 납부하신 계좌로 송금되며, 송금 수수료는 제외됩니다. 얼리버드로 납부하신 경우도 정가가 아닌 실제 납부액 기준으로 환불합니다.</p>';
  const atKo = iso => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }) + ' (한국 시간)'; };
  function agreeDoc(o){
    const g = o.agree && o.agree.at ? o.agree : null;
    const via = g && g.via === 'sign' ? 'sign' : 'camp';
    const box = on => '<span class="ck">' + (on ? '✓' : '') + '</span>';
    const sigs = [['father', '아버지'], ['mother', '어머니']].filter(([k]) => o[k] && o[k].sig);
    return '<div class="doc ko agree" lang="ko">' + HEAD() +
      '<h1>입소·환불 규정 동의 확인서</h1>' +
      '<table class="kv">' +
        '<tr><th>캠프생</th><td>' + (o.childKo ? '<b>' + e(o.childKo) + '</b>' + (o.child ? ' (' + e(o.child) + ')' : '') : blank(o.child)) + '</td><th>생년월일</th><td>' + (o.dob ? dayKo(o.dob) : blank('')) + '</td></tr>' +
        '<tr><th>프로그램</th><td colspan="3">' + blank(o.program) + (o.start ? ' · ' + dayKo(o.start) + ' – ' + dayKo(o.end) : '') + '</td></tr>' +
        '<tr><th>보호자</th><td>' + blank(g && g.by, 140) + '</td><th>연락처</th><td>' + (o.contact ? e(o.contact) : blank('', 120)) + '</td></tr>' +
      '</table>' +
      '<div class="agbox"><p>' + box(g) + ' 아래 <b>개인정보 수집 및 이용</b>에 동의합니다.</p><p>' + box(g) + ' 아래 <b>취소·환불 규정</b>을 확인했고, 이에 동의합니다.</p>' +
        (g ? '<p class="agat">동의 일시: <b>' + e(atKo(g.at)) + '</b> · 동의 방법: ' + (via === 'sign' ? 'INTO 온라인 동의서 서명 링크' : 'INTO 온라인 캠프 신청서') + '에서 직접 확인하고 체크함</p>' : '') + '</div>' +
      '<h2>개인정보 수집 및 이용 안내</h2><table class="kv pv">' + PRIV[via].map(r => '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>').join('') + '</table>' +
      '<h2>취소·환불 규정</h2>' + REFUND +
      (g ? (sigs.length ? '<div class="sigs">' + sigs.map(([k, n]) => '<div class="sig"><div class="sl"><img alt="" src="' + e(o[k].sig) + '"></div><div class="sn">' + e(o[k].name || '') + '</div><div class="sr">' + n + '</div></div>').join('') + '</div>' : '')
         : '<div class="sigs"><div class="sig"><div class="sl"></div><div class="sn">&nbsp;</div><div class="sr">보호자 성명 · 서명</div></div><div class="sig"><div class="sl"></div><div class="sn">&nbsp;</div><div class="sr">날짜</div></div></div>') +
      '<p class="foot">' + (g ? 'INTO 인투유학 온라인 양식 동의 기록 · 이 확인서는 동의 당시의 규정을 그대로 옮긴 것입니다.' : '위 내용을 확인하고 체크 · 서명하신 뒤 INTO 인투유학 담당 선생님께 보내 주세요.') + '</p>' +
    '</div>';
  }
  const HEAD = () => '<header><div class="brand"><img class="logo" src="' + LOGO + '" alt="인투유학"><span>INTO Global Education</span></div><div class="ref">' + US + '</div></header>';

  const CSS = '*{box-sizing:border-box;margin:0;padding:0}body{font:13px/1.55 Georgia,"Times New Roman",serif;color:#111;background:#f2f2f2}' +
    '.doc{width:780px;max-width:100%;margin:24px auto;background:#fff;padding:40px 48px;box-shadow:0 2px 12px rgba(0,0,0,.08)}' +
    '.doc.ko{font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",Pretendard,sans-serif;line-height:1.65;word-break:keep-all}.ko p{text-align:left}' +
    'header{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;border-bottom:2px solid #0d2142;padding-bottom:8px;margin-bottom:20px}' +
    '.brand{display:flex;align-items:center;gap:10px;font:600 12px/1 Arial,sans-serif;color:#555;white-space:nowrap}.brand .logo{height:38px;width:auto;display:block}.ref{font:11px Arial,sans-serif;color:#666;text-align:right}' +
    'h1{font-size:21px;line-height:1.3;text-align:center;margin-bottom:16px}h1 small{font-size:15px;font-weight:400;color:#333}' +
    '.lead{font-size:11.5px;color:#666;text-align:center;margin:-6px 0 14px}' +
    'h2{font-size:14px;margin:16px 0 6px;color:#0d2142}h2 small{font-weight:400;color:#777;font-size:11.5px}p{margin:6px 0;text-align:justify}' +
    '.kv{width:100%;border-collapse:collapse;font:12.5px Arial,sans-serif;margin-bottom:6px}.ko .kv{font-family:inherit}.kv th{text-align:left;color:#555;font-weight:600;padding:5px 8px;background:#f6f6f6;width:105px;white-space:nowrap}.kv td{padding:5px 8px;border-bottom:1px solid #eee}' +
    '.tbc{color:#777}.bl{display:inline-block;border-bottom:1px solid #333;height:1em;vertical-align:-2px}' +
    '.sigs{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:24px}.sig .sl{height:72px;border-bottom:1px solid #111;display:flex;align-items:flex-end}.sig img{max-height:68px;max-width:100%}' +
    '.son{font:italic 12px Georgia,serif;color:#0d2142;padding-bottom:6px}.ko .son{font-family:inherit;font-style:normal}' +
    '.sn{font:600 12.5px Arial,sans-serif;margin-top:5px}.sr{font:11.5px Arial,sans-serif;color:#666}.ko .sn,.ko .sr{font-family:inherit}' +
    '.note{font:11.5px Arial,sans-serif;color:#a00;margin-top:10px}.ko .note{font-family:inherit}' +
    '.agree{font-size:12px;line-height:1.6}.agree h2{margin:14px 0 6px}.agree h3{font-size:12.5px;margin:10px 0 3px;color:#0d2142}.agree p{margin:3px 0}.agree .rf th{width:150px}.agree .pv th{width:105px}.agree .pv td,.agree .rf td{font-size:12px}' +
    '.agbox{border:1.5px solid #0d2142;border-radius:6px;padding:10px 14px;margin:12px 0 4px;background:#f7f9fc}.agbox p{margin:3px 0}.ck{display:inline-block;width:15px;height:15px;border:1.5px solid #0d2142;border-radius:3px;text-align:center;line-height:13px;font-weight:800;color:#0d2142;margin-right:4px;vertical-align:-2px}.agat{font-size:11.5px;color:#444;margin-top:6px!important}' +
    '.foot{font:10.5px Arial,sans-serif;color:#777;margin-top:18px;border-top:1px solid #eee;padding-top:8px}.ko .foot{font-family:inherit}' +
    '.bar{max-width:780px;margin:16px auto 0;display:flex;gap:8px;align-items:center;justify-content:flex-end;font:13px Arial,sans-serif;color:#666}.bar button{padding:9px 16px;border-radius:8px;border:0;background:#0d2142;color:#fff;font-weight:700;cursor:pointer}' +
    '@page{margin:12mm}' +
    '@media print{body{background:#fff}.bar{display:none}.doc{width:auto;max-width:none;margin:0;padding:0;box-shadow:none;break-after:page;page-break-after:always}.doc:last-child{break-after:auto;page-break-after:auto}.doc{zoom:var(--z,1)}}' +
    '@media screen and (max-width:640px){.doc{padding:26px 18px}.sigs{grid-template-columns:1fr;gap:22px}}';

  // 한 장에 맞추기: A4·Letter 어느 쪽으로 인쇄해도 들어가도록 186mm × 252mm 안에 맞춤
  const FIT = '(function(){var W=186*96/25.4,H=252*96/25.4;' +
    'function run(){var box=document.createElement("div");box.style.cssText="position:absolute;left:-9999px;top:0;width:"+W+"px";document.body.appendChild(box);' +
    'var ds=document.querySelectorAll(".doc");for(var i=0;i<ds.length;i++){var c=ds[i].cloneNode(true);c.style.cssText="width:"+W+"px;max-width:none;margin:0;padding:0;box-shadow:none;zoom:1";box.appendChild(c);' +
    'var h=c.scrollHeight;box.removeChild(c);ds[i].style.setProperty("--z",h>H?Math.max(.55,Math.floor(H/h*100)/100):1);}document.body.removeChild(box);}' +
    'if(document.fonts&&document.fonts.ready)document.fonts.ready.then(run);run();' +
    'for(var j=0;j<document.images.length;j++)document.images[j].addEventListener("load",run);window.addEventListener("beforeprint",run);})();';

  // o: 아이 한 명, 또는 형제·자매 여러 명 배열 (아이마다 한글 1쪽 + 영문 1쪽)
  function page(o){
    const L = Array.isArray(o) ? o : [o];
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Travel Consent — ' + e(L.map(x => x.child || '').join(', ')) + '</title><style>' + CSS + '</style></head><body>' +
      '<div class="bar"><span>' + (L.length > 1 ? L.length + '명 · 아이마다 ' : '') + '1쪽 한글 · 2쪽 영문 · 3쪽 환불 규정 동의</span><button onclick="window.print()">인쇄 · PDF 저장 (Print / Save as PDF)</button></div>' + L.map(x => both(x) + (x.agreePage === false || (!(x.agree && x.agree.at) && (x.signedIso || x.signedAt)) ? '' : agreeDoc(x))).join('') + '<script>' + FIT + '<\/script></body></html>';
  }
  // 새 창에 열기 (인쇄·PDF 저장)
  function open(o, win){
    const w = win || window.open('', '_blank');
    if (!w) return false;
    w.document.open(); w.document.write(page(o)); w.document.close(); return true;
  }
  window.INTOLETTER = { body, both, agree: agreeDoc, page, open, css: CSS };
})();
