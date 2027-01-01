---
title: "בדיקת אבטחה (XSS)"
summary: "עמוד בדיקה שהתוכן שלו כולל ניסיונות הזרקה: סקריפט, מטפלי אירועים, javascript: וטיילים גולמיים."
date: 2027-01-20
order: 1
cover: /uploads/cover-about.webp
coverAlt: "איור דוגמה לתמונת השער"
---

טקסט רגיל עם <b>הדגשה מותרת</b> ועם <a href="https://example.org/raw">קישור חיצוני גולמי</a>, ועם <bdi dir="ltr">050-5172128</bdi> וב־<bdi dir="ltr" onclick="alert('XSS_BDI')">ora.balber@mail.huji.ac.il</bdi>.

<script>alert('XSS_SCRIPT')</script>

<img src="/uploads/hero-sample.webp" alt="תמונה גולמית עם base" onerror="alert('XSS_ONERROR')">

<img src="https://example.org/x.png" alt="תמונה חיצונית" onerror="alert('XSS_ONERROR2')">

<div onclick="alert('XSS_CLICK')" style="color:red">טקסט בתוך div</div>

<a href="javascript:alert('XSS_JS')">קישור זדוני</a> וגם [קישור מרקדאון זדוני](javascript:alert('XSS_JS2')) וגם <a href="JaVaScRiPt:alert('XSS_JS3')">עוד קישור</a>.

<iframe src="https://example.org/embed" title="XSS_IFRAME">iframe</iframe>

<svg onload="alert('XSS_SVG')"><circle r="10"></circle></svg>

<form action="https://example.org/"><input name="x" value="XSS_FORM"><button>שלח</button></form>

<style>body{display:none}</style><noscript>XSS_NOSCRIPT</noscript>

![תמונת מרקדאון פנימית](/uploads/body-sample.webp)

[קישור פנימי ליצירת קשר](/contact/)

<details><summary>כותרת מתקפלת מותרת</summary><p>תוכן פנימי מותר</p></details>
