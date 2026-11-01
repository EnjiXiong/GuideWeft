"""Deterministic image-only proposals; no DOM, labels, goals or gold targets."""
import numpy as np
from scipy import ndimage

def propose(image):
    rgb=np.asarray(image.convert('RGB'))
    mask=rgb[:,:,:3].max(axis=2)<195
    components,count=ndimage.label(mask)
    boxes=[]
    for item in ndimage.find_objects(components):
        if item is None:continue
        y,x=item;w=x.stop-x.start;h=y.stop-y.start
        if 110<=w<=500 and 32<=h<=70:
            boxes.append([x.start,y.start,x.stop,y.stop])
    # Spatial order is reproducible; no semantic ranking or target information.
    boxes.sort(key=lambda b:(b[1],b[0]))
    return boxes
