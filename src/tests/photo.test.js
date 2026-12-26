import { expect, test } from "vitest"
import { FILTERS, applyMatrix, cropSide, fitCrop, startCrop } from "@/lib/photo"

const picture = { width: 400, height: 200 }

test("a new photo starts as the largest centred square", () => {
  expect(startCrop(picture)).toEqual({ zoom: 1, x: 200, y: 100 })
  expect(cropSide(picture, 1)).toBe(200)
  expect(cropSide(picture, 2)).toBe(100)
})

test("the crop cannot leave the picture or zoom too far", () => {
  expect(fitCrop(picture, { zoom: 1, x: -50, y: 999 })).toEqual({ zoom: 1, x: 100, y: 100 })
  expect(fitCrop(picture, { zoom: 99, x: 999, y: 0 })).toEqual({ zoom: 4, x: 375, y: 25 })
  expect(fitCrop(picture, { zoom: 0.1, x: 200, y: 100 }).zoom).toBe(1)
})

test("filters change colours but never transparency", () => {
  for (const { id, matrix } of FILTERS) {
    const px = applyMatrix(new Uint8ClampedArray([200, 100, 50, 255]), matrix)
    expect(px[3]).toBe(255)
    if (id === "original") expect([...px]).toEqual([200, 100, 50, 255])
    else expect([...px]).not.toEqual([200, 100, 50, 255])
    if (id === "mono") expect(px[0] === px[1] && px[1] === px[2]).toBe(true)
  }
})
